"use server";

import { SITE_FROZEN_MESSAGE, siteFrozenReason } from "@/lib/site-state";

import { revalidatePath } from "next/cache";
import { one } from "@/lib/supabase/relation";
import { z } from "zod";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { validateReplacementClubLimit } from "@/rules";
import { estimateOrderCost } from "@/rules/transfers";
import { moneySum } from "@/rules/money";
import { completeDirectTransfer } from "@/services/transfers/direct-transfer-service";
import { submitMercadoOrder } from "@/services/transfers/mercado-order-service";

export type TransferActionState = { error?: string; success?: string; /** The Mercato order just placed (highlighted in the order book). */ orderId?: string };
const schema = z.object({ soldPlayerId: z.string().uuid(), boughtPlayerId: z.string().uuid() });

export async function cancelMercadoTransfer(_: TransferActionState, formData: FormData): Promise<TransferActionState> {
  if (await siteFrozenReason()) return { error: SITE_FROZEN_MESSAGE };
  const id = z.string().uuid().safeParse(formData.get("orderId"));
  if (!id.success) return { error: "Ordre invalide." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("cancel_mercado_order", { p_order: id.data });
  if (error?.message.includes("ORDER_FUNDS_OTHERS")) return { error: "Cet ordre finance un autre ordre de ton carnet : supprime d’abord l’ordre qu’il paie." };
  if (error?.message.includes("ORDER_KEEPS_CLUB_LIMIT")) return { error: "Sans cet ordre, tu aurais plus de 4 joueurs du même club : supprime d’abord l’achat concerné." };
  if (error) return { error: "Cet ordre ne peut plus être annulé (mercato fermé). Actualisez la page pour vérifier son état." };
  revalidatePath("/transferts"); revalidatePath("/mon-equipe");
  return { success: "Ordre supprimé : 1 transfert libéré." };
}

/** Transfers already counted against the quota of 4 for this matchday: direct transfers plus Mercato orders (PRD §8.1). */
async function usedQuota(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, squadId: string, matchdayId: string) {
  const [{ count: directs }, { count: orders }] = await Promise.all([
    supabase.from("direct_transfers").select("id", { count: "exact", head: true }).eq("squad_id", squadId).eq("matchday_id", matchdayId).eq("status", "completed"),
    supabase.from("mercado_orders").select("id", { count: "exact", head: true }).eq("squad_id", squadId).eq("matchday_id", matchdayId).in("status", ["pending", "executed"]),
  ]);
  return (directs ?? 0) + (orders ?? 0);
}

const windowOpen = (day: { mercato_stage: string; mercato_closes_at: string | null }) => day.mercato_stage === "open" && (!day.mercato_closes_at || new Date(day.mercato_closes_at) > new Date());

async function loadTransferContext(formData: FormData) {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success || parsed.data.soldPlayerId === parsed.data.boughtPlayerId) return { error: "Sélectionnez un joueur à vendre et un autre à acheter." } as const;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Votre session a expiré." } as const;
  const [{ data: squad }, { data: finance }, { data: matchday }, { data: players }] = await Promise.all([
    supabase.from("squads").select("id, squad_members(player_id, players(id, club_id, marketfoot_value))").eq("gamer_id", user.id).maybeSingle(),
    supabase.from("gamer_finances").select("budget").eq("gamer_id", user.id).maybeSingle(),
    supabase.from("matchdays").select("id, number, status, mercato_stage, mercato_closes_at").in("status", ["open", "mercado"]).order("number").limit(1).maybeSingle(),
    supabase.from("players").select("id, club_id, position, marketfoot_value").in("id", [parsed.data.soldPlayerId, parsed.data.boughtPlayerId]).eq("is_active", true),
  ]);
  if (!squad || !finance || !matchday || !players || players.length !== 2) return { error: "Le transfert ne peut pas être préparé avec les données actuelles." } as const;
  const owned = squad.squad_members.find((member) => member.player_id === parsed.data.soldPlayerId);
  if (!owned) return { error: "Le joueur à vendre ne fait pas partie de votre équipe." } as const;
  if (squad.squad_members.some((member) => member.player_id === parsed.data.boughtPlayerId)) return { error: "Vous possédez déjà ce joueur." } as const;
  const sold = players.find((player) => player.id === parsed.data.soldPlayerId);
  const bought = players.find((player) => player.id === parsed.data.boughtPlayerId);
  if (!sold || !bought) return { error: "Un joueur sélectionné n’est plus disponible." } as const;
  if (sold.position !== bought.position) return { error: "Un transfert doit remplacer un joueur par un joueur du même poste." } as const;
  // In the Mercato every check counts the whole order book: another order can free a club place or pay for this one.
  const { data: orders, error: ordersError } = matchday.status === "mercado"
    ? await supabase.from("mercado_orders").select("sold_player_id, bought_player_id, submitted_sold_value, submitted_bought_value, submitted_tax, fixed_commission, bought:players!mercado_orders_bought_player_id_fkey(club_id)").eq("squad_id", squad.id).eq("matchday_id", matchday.id).eq("status", "pending")
    : { data: [], error: null };
  if (ordersError || !orders) return { error: "Le transfert ne peut pas être préparé avec les données actuelles." } as const;
  if (orders.some((order) => order.sold_player_id === sold.id || order.bought_player_id === bought.id)) return { error: "Un de ces joueurs est déjà dans ton carnet de transferts." } as const;
  const leaving = new Set([sold.id, ...orders.map((order) => order.sold_player_id)]);
  const clubCheck = validateReplacementClubLimit([
    ...squad.squad_members.filter((member) => !leaving.has(member.player_id)).map((member) => ({ clubId: one(member.players)?.club_id ?? "" })),
    ...orders.map((order) => ({ clubId: one(order.bought)?.club_id ?? "" })),
    { clubId: bought.club_id },
  ], bought.club_id);
  if (!clubCheck.ok) return { error: clubCheck.message } as const;
  const pendingOrdersNet = moneySum(...orders.map((order) => estimateOrderCost({ soldValue: Number(order.submitted_sold_value), boughtValue: Number(order.submitted_bought_value), tax: Number(order.submitted_tax), commission: Number(order.fixed_commission) })));
  return { user, squad, finance, matchday, sold, bought, pendingOrdersNet } as const;
}

export async function submitDirectTransfer(_: TransferActionState, formData: FormData): Promise<TransferActionState> {
  if (await siteFrozenReason()) return { error: SITE_FROZEN_MESSAGE };
  const context = await loadTransferContext(formData);
  if ("error" in context) return context;
  if (context.matchday.status !== "open") return { error: "Les transferts directs ne sont possibles que pendant la période ouverte." };
  const supabase = await createSupabaseServerClient();
  const count = await usedQuota(supabase, context.squad.id, context.matchday.id);
  const result = await completeDirectTransfer({ gamerId: context.user.id, matchdayId: context.matchday.id, matchdayNumber: context.matchday.number, soldPlayerId: context.sold.id, boughtPlayerId: context.bought.id, soldValue: Number(context.sold.marketfoot_value), boughtValue: Number(context.bought.marketfoot_value), budget: Number(context.finance.budget), transfersAlreadyMade: count });
  if (!result.ok) return { error: result.message };
  revalidatePath("/mon-equipe"); revalidatePath("/transferts");
  return { success: `Transfert effectué. Taxe : ${new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(result.value.tax)}.` };
}

export async function submitMercadoTransfer(_: TransferActionState, formData: FormData): Promise<TransferActionState> {
  if (await siteFrozenReason()) return { error: SITE_FROZEN_MESSAGE };
  const context = await loadTransferContext(formData);
  if ("error" in context) return context;
  if (context.matchday.status !== "mercado") return { error: "Les ordres Mercato sont possibles uniquement pendant la fenêtre Mercato." };
  if (!windowOpen(context.matchday)) return { error: "Le mercato est fermé : les ordres sont en cours d’exécution." };
  const supabase = await createSupabaseServerClient();
  const count = await usedQuota(supabase, context.squad.id, context.matchday.id);
  const result = await submitMercadoOrder({ squadId: context.squad.id, matchdayId: context.matchday.id, matchdayNumber: context.matchday.number, soldPlayerId: context.sold.id, boughtPlayerId: context.bought.id, soldValue: Number(context.sold.marketfoot_value), boughtValue: Number(context.bought.marketfoot_value), budget: Number(context.finance.budget), pendingOrdersNet: context.pendingOrdersNet, transfersAlreadyMade: count });
  if (!result.ok) return { error: result.message };
  revalidatePath("/transferts");
  return { success: "Ordre Mercato enregistré. Il sera exécuté à la fermeture de la fenêtre.", orderId: String(result.value.orderId) };
}
