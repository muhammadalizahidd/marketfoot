import "server-only";

import { audit } from "@/lib/admin/audit";
import { plannedWindow, type MercatoWindow } from "@/lib/mercato-schedule";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ensureRulesSettings } from "@/services/rules-settings";
import { executeMercado } from "@/services/transfers/mercado-execution-service";

/**
 * The Mercato cycle (docs/MERCATO_CYCLE_PLAN.md, client 11 Dec): after matchday N is settled, the Mercato before N+1 opens
 * (N+1: draft -> mercado), closes (stage frozen: orders stop, the rest of the site keeps working), its orders execute
 * (stage updated) and direct transfers open (N+1: mercado -> open). Each step is used by the admin buttons and by the
 * scheduler (/api/cron/mercato-tick), so a manual step and an automatic one always do the same thing.
 */

type Db = ReturnType<typeof createSupabaseAdminClient>;
export type CycleDay = { id: string; number: number; status: string; mercato_stage: string; mercato_mode: string | null; mercato_opens_at: string | null; mercato_closes_at: string | null; thaw_at: string | null };
export type StepResult = { ok: true; message: string } | { ok: false; error: string };

const errorCode = (message: string) => message.match(/[A-Z][A-Z_]{5,}/)?.[0] ?? "";
const transitionErrors: Record<string, string> = {
  ANOTHER_MATCHDAY_LIVE: "Une autre journée est encore ouverte ou en mercato.",
  PREVIOUS_NOT_SETTLED: "La journée précédente doit être réglée (primes publiées) avant l’ouverture du mercato.",
  NO_PREVIOUS_MATCHDAY: "Pas de mercato avant la première journée : publiez-la directement.",
  MERCADO_ORDERS_MUST_BE_EXECUTED: "Des ordres sont encore en attente : exécutez le mercato d’abord.",
  INVALID_LIFECYCLE_TRANSITION: "Cette étape n’est pas possible dans l’état actuel de la journée.",
  MATCHES_NOT_STARTED: "Tous les matchs de la journée doivent avoir commencé avant sa clôture.",
};

async function activeSeasonDays(db: Db) {
  const { data: season } = await db.from("seasons").select("id").eq("status", "active").order("starts_on", { ascending: false }).limit(1).maybeSingle();
  if (!season) return { seasonId: null, days: [] as CycleDay[] };
  const { data } = await db.from("matchdays").select("id,number,status,mercato_stage,mercato_mode,mercato_opens_at,mercato_closes_at,thaw_at").eq("season_id", season.id).order("number");
  return { seasonId: season.id as string, days: (data ?? []) as CycleDay[] };
}

async function lastKickoff(db: Db, matchdayId: string): Promise<string | null> {
  const { data } = await db.from("matches").select("kickoff_at").eq("matchday_id", matchdayId).eq("is_postponed", false).order("kickoff_at", { ascending: false }).limit(1).maybeSingle();
  return data?.kickoff_at ?? null;
}

export type CycleState = {
  /** The matchday whose Mercato is running. */
  live: CycleDay | null;
  /** The next matchday whose Mercato can open (draft, previous one settled), with its planned window. */
  next: { day: CycleDay; previous: CycleDay; window: MercatoWindow | null } | null;
  /** The draft matchday after a played one that is not settled yet (the Mercato waits for the settlement). */
  waiting: { day: CycleDay; previous: CycleDay } | null;
  /** A matchday open for free transfers. */
  open: CycleDay | null;
  mode: (day: CycleDay) => "auto" | "manual";
};

export async function readCycle(db: Db = createSupabaseAdminClient()): Promise<CycleState> {
  const { settings } = await ensureRulesSettings();
  const { days } = await activeSeasonDays(db);
  const mode = (day: CycleDay) => ((day.mercato_mode ?? settings.schedule.mode ?? "auto") === "manual" ? "manual" : "auto");
  const live = days.find((d) => d.status === "mercado") ?? null;
  const open = days.find((d) => d.status === "open") ?? null;
  let next: CycleState["next"] = null; let waiting: CycleState["waiting"] = null;
  if (!live && !open) {
    const day = days.find((d) => d.status === "draft" && d.number > 1);
    const previous = day ? [...days].reverse().find((d) => d.number < day.number) ?? null : null;
    if (day && previous) {
      if (previous.status === "settled") next = { day, previous, window: plannedWindow(day, await lastKickoff(db, previous.id), settings.schedule) };
      else if (previous.status === "closed" || previous.status === "open") waiting = { day, previous };
    }
  }
  return { live, next, waiting, open, mode };
}

/** Opens the Mercato before `matchdayId` (or the next eligible matchday). Missing window times are filled from the schedule. */
export async function openMercatoWindow(actorId: string, matchdayId?: string): Promise<StepResult> {
  const db = createSupabaseAdminClient();
  const cycle = await readCycle(db);
  if (cycle.live) return { ok: false, error: `Le mercato avant la journée ${cycle.live.number} est déjà en cours.` };
  if (cycle.waiting && (!matchdayId || matchdayId === cycle.waiting.day.id)) return { ok: false, error: `Réglez d’abord la journée ${cycle.waiting.previous.number} : le mercato avant la journée ${cycle.waiting.day.number} ouvre après la publication des primes.` };
  const target = cycle.next && (!matchdayId || matchdayId === cycle.next.day.id) ? cycle.next : null;
  if (!target) return { ok: false, error: cycle.open ? `La journée ${cycle.open.number} est ouverte : clôturez-la et réglez-la avant le prochain mercato.` : "Aucune journée prête pour un mercato (créez la journée suivante dans Saisie)." };
  const now = new Date();
  const closesAt = target.window && new Date(target.window.closesAt) > now ? target.window.closesAt : new Date(now.getTime() + 86_400_000).toISOString();
  const thawAt = target.window && new Date(target.window.thawAt) >= new Date(closesAt) ? target.window.thawAt : closesAt;
  await db.from("matchdays").update({ mercato_closes_at: closesAt, thaw_at: thawAt }).eq("id", target.day.id);
  const { error } = await db.rpc("admin_transition_matchday", { p_actor_id: actorId, p_matchday_id: target.day.id, p_next_status: "mercado" });
  if (error) return { ok: false, error: transitionErrors[errorCode(error.message)] ?? "Ouverture du mercato impossible." };
  return { ok: true, message: `Mercato ouvert avant la journée ${target.day.number}.` };
}

/** Closes the order book (stage frozen). Only Mercato orders stop: line-up, captain, bonus and predictions stay open. */
export async function closeMercatoWindow(actorId: string, matchdayId: string, early: boolean): Promise<StepResult> {
  const db = createSupabaseAdminClient();
  const { data: day } = await db.from("matchdays").select("id,number,status,mercato_stage,mercato_closes_at").eq("id", matchdayId).single();
  if (!day || day.status !== "mercado" || day.mercato_stage !== "open") return { ok: false, error: "Le mercato n’est pas ouvert." };
  const patch: Record<string, string> = { mercato_stage: "frozen" };
  if (early || !day.mercato_closes_at || new Date(day.mercato_closes_at) > new Date()) patch.mercato_closes_at = new Date().toISOString();
  const { error } = await db.from("matchdays").update(patch).eq("id", day.id).eq("mercato_stage", "open");
  if (error) return { ok: false, error: "Fermeture du mercato impossible." };
  await audit(actorId, "mercato.close", "matchday", day.id, { number: day.number, early });
  return { ok: true, message: `Mercato fermé avant la journée ${day.number} : plus aucun ordre.` };
}

/** Executes the order book and applies the demand effect (stage updated). */
export async function executeMercatoWindow(actorId: string, matchdayId: string): Promise<StepResult> {
  const db = createSupabaseAdminClient();
  const { data: day } = await db.from("matchdays").select("id,number,status,mercato_stage").eq("id", matchdayId).single();
  if (!day || day.status !== "mercado" || day.mercato_stage !== "frozen") return { ok: false, error: "Fermez d’abord le mercato avant d’exécuter les ordres." };
  try {
    const review = await executeMercado(actorId, day.id);
    await db.from("matchdays").update({ mercato_stage: "updated" }).eq("id", day.id);
    return { ok: true, message: `Ordres exécutés : ${review.orders.filter((order) => order.outcome === "executed").length}.` };
  } catch (error) { return { ok: false, error: error instanceof Error ? error.message : "L’exécution du mercato a échoué." }; }
}

/** Ends the Mercato and opens direct transfers for the matchday (mercado -> open). */
export async function openDirectTransfers(actorId: string, matchdayId: string): Promise<StepResult> {
  const db = createSupabaseAdminClient();
  const { data: day } = await db.from("matchdays").select("id,number,status,mercato_stage").eq("id", matchdayId).single();
  if (!day || day.status !== "mercado" || day.mercato_stage !== "updated") return { ok: false, error: "Exécutez d’abord les ordres du mercato." };
  const { error } = await db.rpc("admin_transition_matchday", { p_actor_id: actorId, p_matchday_id: day.id, p_next_status: "open" });
  if (error) return { ok: false, error: transitionErrors[errorCode(error.message)] ?? "Ouverture des transferts directs impossible." };
  await audit(actorId, "mercato.direct_transfers", "matchday", day.id, { number: day.number });
  return { ok: true, message: `Transferts directs ouverts pour la journée ${day.number}.` };
}

/** Closes a played matchday (squad snapshot for the settlement). */
export async function closeMatchday(actorId: string, matchdayId: string): Promise<StepResult> {
  const db = createSupabaseAdminClient();
  const { error } = await db.rpc("admin_transition_matchday", { p_actor_id: actorId, p_matchday_id: matchdayId, p_next_status: "closed" });
  if (error) return { ok: false, error: transitionErrors[errorCode(error.message)] ?? "Clôture de la journée impossible." };
  return { ok: true, message: "Journée clôturée : les équipes sont figées pour le règlement." };
}

/** The admin account the scheduler acts as (the database functions require an admin actor); its audit rows say "scheduler". */
async function schedulerActor(db: Db): Promise<string | null> {
  const { data } = await db.from("profiles").select("id").eq("role", "admin").order("created_at").limit(1).maybeSingle();
  return data?.id ?? null;
}

/**
 * One scheduler tick (client, 11 Dec): runs every step whose planned time has passed, in order, for matchdays in "auto" mode.
 * A manual step taken between two ticks is simply the state the next tick starts from. Returns what it did.
 */
export async function runMercatoTick(now = new Date()): Promise<{ steps: string[]; note: string | null }> {
  const db = createSupabaseAdminClient();
  const actor = await schedulerActor(db);
  if (!actor) return { steps: [], note: "Aucun compte administrateur pour le planificateur." };
  const steps: string[] = []; let note: string | null = null;
  const log = async (result: StepResult, action: string, dayId: string) => {
    steps.push(result.ok ? result.message : `${action}: ${result.error}`);
    await audit(actor, `scheduler.${action}`, "matchday", dayId, { ok: result.ok, detail: result.ok ? result.message : result.error });
    return result.ok;
  };
  for (let guard = 0; guard < 4; guard++) {
    const cycle = await readCycle(db);
    const live = cycle.live;
    if (live) {
      if (cycle.mode(live) === "manual") { note = `Mercato avant J${live.number} en mode manuel.`; break; }
      const closes = live.mercato_closes_at ? new Date(live.mercato_closes_at) : null;
      if (live.mercato_stage === "open" && closes && closes <= now) { if (await log(await closeMercatoWindow(actor, live.id, false), "close", live.id)) continue; break; }
      if (live.mercato_stage === "frozen" && (!closes || closes <= now)) { if (await log(await executeMercatoWindow(actor, live.id), "execute", live.id)) continue; break; }
      if (live.mercato_stage === "updated" && (!live.thaw_at || new Date(live.thaw_at) <= now)) { if (await log(await openDirectTransfers(actor, live.id), "direct_transfers", live.id)) continue; break; }
      note = live.mercato_stage === "open" && closes ? `Fermeture automatique prévue le ${closes.toISOString()}.` : null;
      break;
    }
    if (cycle.waiting) {
      if (cycle.mode(cycle.waiting.day) === "auto") note = `Mercato avant J${cycle.waiting.day.number} en attente du règlement de J${cycle.waiting.previous.number}.`;
      break;
    }
    if (cycle.next && cycle.mode(cycle.next.day) === "auto" && cycle.next.window && new Date(cycle.next.window.opensAt) <= now) {
      if (await log(await openMercatoWindow(actor, cycle.next.day.id), "open", cycle.next.day.id)) continue;
    }
    break;
  }
  await db.from("site_state").update({ scheduler_tick_at: now.toISOString(), scheduler_note: note }).eq("id", true);
  return { steps, note };
}
