"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/admin";
import { audit } from "@/lib/admin/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { closeMercatoWindow, executeMercatoWindow, openDirectTransfers, openMercatoWindow, type StepResult } from "@/services/transfers/mercato-cycle";
import type { AdminActionState } from "./actions";

const uuid = z.string().uuid();
const refresh = () => { for (const path of ["/admin/mercato", "/admin", "/transferts", "/mon-equipe", "/pronostics", "/joueurs"]) revalidatePath(path); revalidatePath("/admin/managers", "layout"); };
const code = (message: string) => message.match(/[A-Z][A-Z_]{5,}/)?.[0];
const failures: Record<string, string> = {
  INVALID_LIFECYCLE_TRANSITION: "Cette transition n’est pas autorisée dans l’état actuel de la journée.",
  NO_COMPLETED_RUN: "Aucune exécution à annuler.", RUN_NOT_REVERSIBLE: "Cette exécution est trop ancienne pour être annulée automatiquement.",
  MATCHDAY_NOT_MERCADO: "La journée n’est plus en phase Mercato.", MATCHDAY_CLOSED: "La journée est clôturée : ce transfert ne peut plus être annulé.",
  INSUFFICIENT_BUDGET_TO_REVERSE: "Le budget du manager est insuffisant pour annuler ce transfert.", BOUGHT_PLAYER_NOT_OWNED: "Le joueur acheté n’est plus dans l’équipe.",
  SOLD_PLAYER_ALREADY_OWNED: "Le joueur vendu est déjà de retour dans l’équipe.", ALREADY_CANCELLED: "Ce transfert est déjà annulé.",
};

async function loadDay(matchdayId: string) {
  const { data } = await createSupabaseAdminClient().from("matchdays").select("id,number,status,mercato_stage,mercato_closes_at").eq("id", matchdayId).single();
  return data;
}
const dayInput = z.object({ matchdayId: uuid });
const done = (result: StepResult): AdminActionState => { refresh(); return result.ok ? { success: result.message } : { error: result.error }; };

/** "Ouvrir le mercato": opens the Mercato before the next matchday (the previous one must be settled). Never freezes the site. */
export async function openMercato(_: AdminActionState, form: FormData): Promise<AdminActionState> {
  const actor = await requireAdmin();
  const result = await openMercatoWindow(actor.id);
  if (result.ok) await audit(actor.id, "mercato.open", "matchday", null, { manual: true });
  return done(result);
}

export async function extendMercato(_: AdminActionState, form: FormData): Promise<AdminActionState> {
  const actor = await requireAdmin();
  const parsed = dayInput.extend({ hours: z.coerce.number().min(0.5).max(72) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Durée invalide (0,5 à 72 heures)." };
  const day = await loadDay(parsed.data.matchdayId);
  if (!day || day.mercato_stage !== "open") return { error: "Le mercato n’est pas ouvert." };
  const base = Math.max(Date.now(), day.mercato_closes_at ? new Date(day.mercato_closes_at).getTime() : 0);
  const closes = new Date(base + parsed.data.hours * 3_600_000).toISOString();
  const { data: row } = await createSupabaseAdminClient().from("matchdays").select("thaw_at").eq("id", day.id).single();
  // Direct transfers never open before the (new) closing time.
  const thaw = row?.thaw_at && new Date(row.thaw_at) > new Date(closes) ? row.thaw_at : closes;
  await createSupabaseAdminClient().from("matchdays").update({ mercato_closes_at: closes, thaw_at: thaw }).eq("id", day.id);
  await audit(actor.id, "mercato.extend", "matchday", day.id, { closes });
  refresh();
  return { success: "Mercato prolongé." };
}

/** "Fermer le mercato": no more orders. Only the order book closes; the rest of the site stays open (client, 11 Dec). */
export async function freezeMercato(_: AdminActionState, form: FormData): Promise<AdminActionState> {
  const actor = await requireAdmin();
  const parsed = dayInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Journée invalide." };
  return done(await closeMercatoWindow(actor.id, parsed.data.matchdayId, true));
}

export async function reopenMercato(_: AdminActionState, form: FormData): Promise<AdminActionState> {
  const actor = await requireAdmin();
  const parsed = dayInput.extend({ hours: z.coerce.number().min(0.5).max(72).default(1) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Journée invalide." };
  const day = await loadDay(parsed.data.matchdayId);
  if (!day || day.status !== "mercado" || day.mercato_stage !== "frozen") return { error: "Le mercato ne peut être rouvert qu’après sa fermeture, avant l’exécution des ordres." };
  // The closing time has passed (orders are refused after it): reopen for the given duration.
  const closes = new Date(Date.now() + parsed.data.hours * 3_600_000).toISOString();
  await createSupabaseAdminClient().from("matchdays").update({ mercato_stage: "open", mercato_closes_at: closes }).eq("id", day.id);
  await audit(actor.id, "mercato.reopen", "matchday", day.id, { number: day.number, closes });
  refresh();
  return { success: "Mercato rouvert : les managers peuvent de nouveau placer des ordres." };
}

/** "Exécuter les ordres": executes the order book and applies the demand effect. */
export async function updateMercatoValues(_: AdminActionState, form: FormData): Promise<AdminActionState> {
  const actor = await requireAdmin();
  const parsed = dayInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Journée invalide." };
  return done(await executeMercatoWindow(actor.id, parsed.data.matchdayId));
}

/** "Annuler le mercato": reverses the executed run (orders back to pending, budgets and values restored). */
export async function rollbackMercato(_: AdminActionState, form: FormData): Promise<AdminActionState> {
  const actor = await requireAdmin();
  const parsed = dayInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Journée invalide." };
  const day = await loadDay(parsed.data.matchdayId);
  if (!day || day.status !== "mercado" || day.mercato_stage !== "updated") return { error: "Aucune mise à jour à annuler." };
  const db = createSupabaseAdminClient();
  const { data, error } = await db.rpc("admin_rollback_mercado_run", { p_actor: actor.id, p_matchday: day.id });
  if (error) return { error: failures[code(error.message) ?? ""] ?? "Annulation impossible." };
  await db.from("matchdays").update({ mercato_stage: "frozen" }).eq("id", day.id);
  refresh();
  return { success: `Mercato annulé : ${data ?? 0} ordre(s) remis en attente.` };
}

/** "Ouvrir les transferts directs": ends the Mercato; the matchday becomes open (free transfers, progressive freeze). */
export async function thawSite(_: AdminActionState, form: FormData): Promise<AdminActionState> {
  const actor = await requireAdmin();
  const parsed = dayInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Journée invalide." };
  return done(await openDirectTransfers(actor.id, parsed.data.matchdayId));
}

/** Auto / manual for one matchday's Mercato ("" = season default in Paramètres). */
export async function setMercatoMode(_: AdminActionState, form: FormData): Promise<AdminActionState> {
  const actor = await requireAdmin();
  const parsed = dayInput.extend({ mode: z.enum(["", "auto", "manual"]) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Mode invalide." };
  const mode = parsed.data.mode || null;
  await createSupabaseAdminClient().from("matchdays").update({ mercato_mode: mode }).eq("id", parsed.data.matchdayId);
  await audit(actor.id, "mercato.mode", "matchday", parsed.data.matchdayId, { mode });
  refresh();
  return { success: mode === "manual" ? "Mercato en mode manuel." : mode === "auto" ? "Mercato en mode automatique." : "Mode par défaut de la saison." };
}

export async function cancelMercadoOrderAdmin(_: AdminActionState, form: FormData): Promise<AdminActionState> {
  const actor = await requireAdmin();
  const parsed = z.object({ orderId: uuid }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Ordre invalide." };
  const db = createSupabaseAdminClient();
  const { data: order } = await db.from("mercado_orders").select("id,status,matchday_id").eq("id", parsed.data.orderId).single();
  if (!order || order.status !== "pending") return { error: "Cet ordre n’est plus en attente." };
  const day = await loadDay(order.matchday_id);
  if (!day || day.status !== "mercado" || day.mercato_stage === "updated") return { error: "L’ordre ne peut plus être annulé (ordres déjà exécutés)." };
  const { error } = await db.from("mercado_orders").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", order.id).eq("status", "pending");
  if (error) return { error: "Annulation impossible." };
  await audit(actor.id, "mercado.order.cancel", "mercado_order", order.id, { by: "admin" });
  refresh();
  return { success: "Ordre annulé : le manager récupère un emplacement." };
}

export async function cancelFreeTransfer(_: AdminActionState, form: FormData): Promise<AdminActionState> {
  const actor = await requireAdmin();
  const parsed = z.object({ transferId: uuid }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Transfert invalide." };
  const { error } = await createSupabaseAdminClient().rpc("admin_cancel_direct_transfer", { p_actor: actor.id, p_transfer: parsed.data.transferId });
  if (error) return { error: failures[code(error.message) ?? ""] ?? "Annulation impossible." };
  refresh();
  return { success: "Transfert annulé : équipe, budget et valeurs rétablis." };
}
