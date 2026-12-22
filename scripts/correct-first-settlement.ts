/**
 * One-off correction of the matchday settled before the client's rules of 16 Dec 2026 (docs/RESULT_CALCULATION_PLAN.md, step 5):
 *  1. adds the stored base primes to the players' MarketFoot values;
 *  2. moves the blocked money to the budgets, with one ledger line per manager;
 *  3. recalculates that settlement's ranking snapshots.
 *
 *   npx tsx scripts/correct-first-settlement.ts            read-only preview
 *   npx tsx scripts/correct-first-settlement.ts --apply    backup to backups/, then write everything in one transaction
 *
 * It refuses to run when anything moved since the settlement (transfers, Mercato, corrections) or when it already ran.
 */
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { applyPrimeToValue } from "../src/rules/settlement";

type Query = <T = Record<string, string>>(sql: string, params?: unknown[]) => Promise<T[]>;
const cents = (value: string | number) => Math.round(Number(value) * 100);
const euros = (value: number) => (value / 100).toFixed(2);

export type Correction = {
  settlementId: string; matchdayId: string; completedAt: string;
  players: { id: string; before: string; after: string }[];
  finances: { gamerId: string; blocked: string }[];
  rows: { gamerId: string; username: string; oldTotal: string; oldRank: number; squad: string; budget: string; total: string; rank: number }[];
};

export async function planCorrection(q: Query): Promise<Correction> {
  const settlements = await q("select s.id, s.matchday_id, s.completed_at::text completed_at from public.matchday_settlements s join public.matchdays d on d.id = s.matchday_id join public.seasons se on se.id = d.season_id where s.status = 'completed' and se.is_current");
  if (settlements.length !== 1) throw new Error(`Expected exactly one settled matchday, found ${settlements.length}.`);
  const { id: settlementId, matchday_id: matchdayId, completed_at: completedAt } = settlements[0];
  if ((await q("select 1 from public.player_value_history where settlement_id = $1 and value_kind = 'marketfoot_value' limit 1", [settlementId])).length) throw new Error("This settlement already moved the MarketFoot values.");
  const [floorRow] = await q("select public.rule_num('market.valueFloor') floor");

  const primes = await q("select h.player_id, h.next_value - h.previous_value prime, p.marketfoot_value from public.player_value_history h join public.players p on p.id = h.player_id where h.settlement_id = $1 and h.value_kind = 'real_value' and h.reason = 'matchday_settlement'", [settlementId]);
  const players = primes.map((row) => ({ id: row.player_id, before: euros(cents(row.marketfoot_value)), after: euros(cents(applyPrimeToValue(Number(row.marketfoot_value), Number(row.prime), Number(floorRow.floor)))) }));
  const change = new Map(players.map((p) => [p.id, cents(p.after) - cents(p.before)]));

  const members = await q("select s.gamer_id, sm.player_id, p.marketfoot_value from public.squads s join public.squad_members sm on sm.squad_id = s.id join public.players p on p.id = sm.player_id");
  const snapshots = await q("select r.gamer_id, p.username, r.total_wealth, r.squad_value, r.budget, r.locked_account, r.general_rank, f.budget now_budget, f.blocked_account now_blocked from public.ranking_snapshots r join public.profiles p on p.id = r.gamer_id join public.gamer_finances f on f.gamer_id = r.gamer_id where r.settlement_id = $1", [settlementId]);
  const rows = snapshots.map((row) => {
    const squad = members.filter((m) => m.gamer_id === row.gamer_id);
    const now = squad.reduce((sum, m) => sum + cents(m.marketfoot_value), 0);
    if (now !== cents(row.squad_value) || cents(row.now_budget) !== cents(row.budget) || cents(row.now_blocked) !== cents(row.locked_account)) throw new Error(`${row.username}: the squad or the budget moved since the settlement. Nothing was changed.`);
    const after = now + squad.reduce((sum, m) => sum + (change.get(m.player_id) ?? 0), 0);
    const budget = cents(row.budget) + cents(row.locked_account);
    return { gamerId: row.gamer_id, username: row.username, oldTotal: euros(cents(row.total_wealth)), oldRank: Number(row.general_rank), squad: euros(after), budget: euros(budget), total: euros(after + budget), rank: 0 };
  }).sort((a, b) => cents(b.total) - cents(a.total) || (a.gamerId < b.gamerId ? -1 : 1));
  rows.forEach((row, index) => { row.rank = index + 1; });
  const finances = (await q("select gamer_id, blocked_account from public.gamer_finances where blocked_account > 0")).map((row) => ({ gamerId: row.gamer_id, blocked: euros(cents(row.blocked_account)) }));
  return { settlementId, matchdayId, completedAt, players, finances, rows };
}

/** Run inside a transaction that also ran planCorrection under the same locks. */
export async function applyCorrection(q: Query, plan: Correction): Promise<void> {
  const json = (value: unknown) => JSON.stringify(value);
  await q("update public.players p set marketfoot_value = x.after::numeric, updated_at = now() from jsonb_to_recordset($1::jsonb) x(id uuid, after text) where p.id = x.id", [json(plan.players)]);
  // Dated at the settlement, so value charts and the "since" filters place the change on its matchday.
  await q("insert into public.player_value_history(player_id, matchday_id, settlement_id, value_kind, previous_value, next_value, reason, created_at) select x.id, $2, $3, 'marketfoot_value', x.before::numeric, x.after::numeric, 'matchday_settlement', $4::timestamptz from jsonb_to_recordset($1::jsonb) x(id uuid, before text, after text)", [json(plan.players), plan.matchdayId, plan.settlementId, plan.completedAt]);
  await q("insert into public.financial_ledger(gamer_id, event_type, budget_delta, locked_account_delta, idempotency_key, metadata) select x.\"gamerId\", 'admin_correction', x.blocked::numeric, -x.blocked::numeric, 'blocked-to-budget-2026-12:' || x.\"gamerId\", '{\"reason\":\"Règles du 16/12/2026 : compte bloqué versé au budget\"}'::jsonb from jsonb_to_recordset($1::jsonb) x(\"gamerId\" uuid, blocked text)", [json(plan.finances)]);
  await q("update public.gamer_finances f set budget = f.budget + x.blocked::numeric, blocked_account = f.blocked_account - x.blocked::numeric, updated_at = now() from jsonb_to_recordset($1::jsonb) x(\"gamerId\" uuid, blocked text) where f.gamer_id = x.\"gamerId\"", [json(plan.finances)]);
  await q("update public.ranking_snapshots r set squad_value = x.squad::numeric, budget = x.budget::numeric, locked_account = 0, total_wealth = x.total::numeric, general_rank = x.rank from jsonb_to_recordset($1::jsonb) x(\"gamerId\" uuid, squad text, budget text, total text, rank integer) where r.settlement_id = $2 and r.gamer_id = x.\"gamerId\"", [json(plan.rows), plan.settlementId]);
  const [check] = await q("select count(*) bad from public.ranking_snapshots r join public.gamer_finances f on f.gamer_id = r.gamer_id where r.settlement_id = $1 and r.total_wealth <> f.budget + f.blocked_account + coalesce((select sum(p.marketfoot_value) from public.squads s join public.squad_members sm on sm.squad_id = s.id join public.players p on p.id = sm.player_id where s.gamer_id = r.gamer_id), 0)", [plan.settlementId]);
  if (Number(check.bad) !== 0) throw new Error("The corrected ranking does not equal players + budget; rolling back.");
}

const tables = ["players", "player_value_history", "gamer_finances", "financial_ledger", "ranking_snapshots", "squad_members"];

async function main() {
  const apply = process.argv.includes("--apply");
  const env = fs.readFileSync(".env.local", "utf8").split(/\r?\n/).find((line) => line.startsWith("DATABASE_URL="));
  if (!env) throw new Error("DATABASE_URL missing in .env.local");
  const url = new URL(env.slice(13).trim().replace(/^['"]|['"]$/g, ""));
  const ref = url.hostname.replace(/^db\./, "").split(".")[0];
  const db = new pg.Client({ host: "aws-0-ap-southeast-1.pooler.supabase.com", port: 5432, user: `postgres.${ref}`, password: decodeURIComponent(url.password), database: "postgres", ssl: { rejectUnauthorized: false } });
  const q: Query = async (sql, params) => (await db.query(sql, params as never)).rows as never;
  await db.connect();
  try {
    await db.query(apply ? "begin" : "begin read only");
    if (apply) await db.query(`lock table ${tables.map((t) => `public.${t}`).join(", ")} in share row exclusive mode`);
    const plan = await planCorrection(q);
    console.log(`${plan.players.length} player values, ${plan.finances.length} blocked accounts to move to the budget.`);
    console.table(plan.rows.map((r) => ({ manager: r.username, "total now": r.oldTotal, "total after": r.total, "19 players": r.squad, budget: r.budget, rank: `${r.oldRank} -> ${r.rank}` })));
    if (!apply) { await db.query("rollback"); console.log("Preview only: nothing written. Add --apply to run it."); return; }
    fs.mkdirSync("backups", { recursive: true });
    const backup: Record<string, unknown[]> = {};
    for (const table of tables) backup[table] = await q(`select * from public.${table}`);
    const file = `backups/first-settlement-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    fs.writeFileSync(file, JSON.stringify(backup));
    await applyCorrection(q, plan);
    await db.query("commit");
    console.log(`Done. Backup: ${file}`);
  } catch (error) {
    await db.query("rollback").catch(() => undefined);
    throw error;
  } finally { await db.end(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
