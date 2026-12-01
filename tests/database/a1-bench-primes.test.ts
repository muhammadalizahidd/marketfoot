// A1 · Bench players must not credit the Budget (PRD §11.1, §6).
// A bench row keeps its prime in settlement_player_effects.gamer_effect (Bench ranking) but moves no money.
import test from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { ADMIN, GAMER, bootDb, seedWorld } from "../helpers/db";

let db: PGlite; let w: Awaited<ReturnType<typeof seedWorld>>;
test.before(async () => { db = await bootDb(); w = await seedWorld(db); });

const finance = async () => {
  const [f] = await w.q<{ budget: string; blocked_account: string }>("select budget,blocked_account from gamer_finances where gamer_id=$1", [GAMER]);
  return { budget: Number(f.budget), locked: Number(f.blocked_account) };
};

test("a scoring bench player leaves gamer_finances untouched, still counts in the Bench ranking, and rollback restores finances", async () => {
  const pick = (position: string, count: number) => w.squad.filter((p) => p.position === position).slice(0, count).map((p) => p.id);
  const starters = [...pick("GK", 1), ...pick("DF", 4), ...pick("MF", 3), ...pick("FW", 3)];
  await db.query("select update_squad_lineup($1,$2::uuid[],$3,$4)", [GAMER, starters, starters[0], w.day]);
  const fixture = (await w.q<{ id: string }>("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at) values($1,$2,$3,now()+interval '1 day') returning id", [w.day, w.clubs[0], w.clubs[1]]))[0].id;
  await db.query("update matches set kickoff_at=now()-interval '1 minute' where id=$1", [fixture]);
  await db.query("select admin_transition_matchday($1,$2,'mercado')", [ADMIN, w.day]);
  await db.query("select admin_transition_matchday($1,$2,'closed')", [ADMIN, w.day]);
  await db.query("update matches set home_score=1,away_score=0 where id=$1", [fixture]);

  const starter = (await w.q<{ id: string; player_id: string }>("select id,player_id from matchday_squad_snapshots where gamer_id=$1 and matchday_id=$2 and is_starter order by id limit 1", [GAMER, w.day]))[0];
  const bench = (await w.q<{ id: string; player_id: string }>("select id,player_id from matchday_squad_snapshots where gamer_id=$1 and matchday_id=$2 and not is_starter order by id limit 1", [GAMER, w.day]))[0];
  assert.ok(starter && bench, "the lineup produces starter and bench snapshots");

  const settlement = (await w.q<{ id: string }>("insert into matchday_settlements(matchday_id,rules_version,requested_by) values($1,'v3.2.0',$2) returning id", [w.day, ADMIN]))[0].id;
  const starterEffect = { snapshotId: starter.id, gamerId: GAMER, playerId: starter.player_id, normalEffect: 100000, captainAdjustment: 0, gamerEffect: 100000, budgetDelta: 70000, lockedAccountDelta: 30000, calculation: { isStarter: true, bench: false } };
  const benchEffect = { snapshotId: bench.id, gamerId: GAMER, playerId: bench.player_id, normalEffect: 321000, captainAdjustment: 0, gamerEffect: 321000, budgetDelta: 0, lockedAccountDelta: 0, calculation: { isStarter: false, bench: true } };
  const payload = { effects: [starterEffect, benchEffect], playerValues: [{ playerId: starter.player_id, normalEffect: 100000 }, { playerId: bench.player_id, normalEffect: 321000 }] };
  const before = await finance();

  // The SQL boundary refuses a bench row that tries to move money (old 70/30 behaviour), whatever the payload says.
  const legacyBench = { ...benchEffect, budgetDelta: 224700, lockedAccountDelta: 96300, calculation: { isStarter: true } };
  await assert.rejects(db.query("select commit_matchday_settlement($1,$2,$3::jsonb)", [ADMIN, settlement, JSON.stringify({ ...payload, effects: [starterEffect, legacyBench] })]), /BENCH_EFFECT_MOVES_MONEY/);
  // Starter rows still have to balance.
  await assert.rejects(db.query("select commit_matchday_settlement($1,$2,$3::jsonb)", [ADMIN, settlement, JSON.stringify({ ...payload, effects: [{ ...starterEffect, budgetDelta: 0, lockedAccountDelta: 0 }, benchEffect] })]), /UNBALANCED_EFFECT/);
  assert.deepEqual(await finance(), before, "refused commits change nothing");

  await db.query("select commit_matchday_settlement($1,$2,$3::jsonb)", [ADMIN, settlement, JSON.stringify(payload)]);
  const after = await finance();
  assert.equal(after.budget, before.budget + 70000, "only the starter credits the Budget");
  assert.equal(after.locked, before.locked + 30000, "only the starter credits the blocked account");

  const [gamerEffect] = await w.q<{ gross_effect: string; budget_delta: string; locked_account_delta: string }>("select gross_effect,budget_delta,locked_account_delta from settlement_gamer_effects where settlement_id=$1 and gamer_id=$2", [settlement, GAMER]);
  assert.deepEqual([Number(gamerEffect.gross_effect), Number(gamerEffect.budget_delta), Number(gamerEffect.locked_account_delta)], [100000, 70000, 30000]);
  const [ledger] = await w.q<{ budget_delta: string; locked_account_delta: string }>("select budget_delta,locked_account_delta from financial_ledger where settlement_id=$1 and event_type='matchday_settlement'", [settlement]);
  assert.deepEqual([Number(ledger.budget_delta), Number(ledger.locked_account_delta)], [70000, 30000]);
  const [benchRow] = await w.q<{ gamer_effect: string }>("select gamer_effect from settlement_player_effects where settlement_id=$1 and snapshot_id=$2", [settlement, bench.id]);
  assert.equal(Number(benchRow.gamer_effect), 321000, "the bench prime is stored for the Bench ranking");

  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [GAMER]);
  const [rank] = await w.q<{ primes: string; bench_primes: string }>("select primes,bench_primes from public.ranking_core($1,'bench','all',34) where gamer_id=$2", [w.season, GAMER]);
  assert.equal(Number(rank.bench_primes), 321000, "Bench ranking still counts the bench prime");
  assert.equal(Number(rank.primes), 100000, "Primes ranking counts starters only");
  await db.query("select set_config('request.jwt.claim.sub','',false)");

  await db.query("select rollback_matchday_settlement($1,$2,'A1 rollback check')", [ADMIN, settlement]);
  assert.deepEqual(await finance(), before, "rollback restores the pre-settlement finances");
});
