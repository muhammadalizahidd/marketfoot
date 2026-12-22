// Client, 16 Dec 2026: base primes move the MarketFoot value, and one total (19 players + budget) drives the ranking.
import test from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { ADMIN, GAMER, bootDb, seedWorld } from "../helpers/db";
import { applyCorrection, planCorrection } from "../../scripts/correct-first-settlement";

type World = Awaited<ReturnType<typeof seedWorld>>;

/** A closed matchday with a settlement ready to commit: captain +100k (x2), substitute +50k, one starter falling to the floor, one unowned player. */
async function prepare(db: PGlite, w: World) {
  const pick = (position: string, count: number) => w.squad.filter((p) => p.position === position).slice(0, count).map((p) => p.id);
  const starters = [...pick("GK", 1), ...pick("DF", 4), ...pick("MF", 3), ...pick("FW", 3)];
  await db.query("select update_squad_lineup($1,$2::uuid[],$3,$4)", [GAMER, starters, starters[0], w.day]);
  const fixture = (await w.q<{ id: string }>("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at) values($1,$2,$3,now()+interval '1 day') returning id", [w.day, w.clubs[0], w.clubs[1]]))[0].id;
  await db.query("update matches set kickoff_at=now()-interval '1 minute' where id=$1", [fixture]);
  await db.query("select admin_transition_matchday($1,$2,'closed')", [ADMIN, w.day]);
  await db.query("update matches set home_score=1,away_score=0 where id=$1", [fixture]);
  const snaps = await w.q<{ id: string; player_id: string; is_starter: boolean }>("select id,player_id,is_starter from matchday_squad_snapshots where gamer_id=$1 and matchday_id=$2", [GAMER, w.day]);
  const captain = snaps.find((s) => s.player_id === starters[0])!, falling = snaps.find((s) => s.player_id === starters[1])!, bench = snaps.find((s) => !s.is_starter)!;
  const unowned = w.spare[0].id;
  const effect = (s: { id: string; player_id: string }, normal: number, gamer: number, isStarter: boolean) => ({ snapshotId: s.id, gamerId: GAMER, playerId: s.player_id, normalEffect: normal, captainAdjustment: gamer - normal, gamerEffect: gamer, budgetDelta: isStarter ? gamer : 0, lockedAccountDelta: 0, calculation: { isStarter, bench: !isStarter } });
  const settlement = (await w.q<{ id: string }>("insert into matchday_settlements(matchday_id,rules_version,requested_by) values($1,'v3.2.0',$2) returning id", [w.day, ADMIN]))[0].id;
  const payload = {
    effects: [effect(captain, 100_000, 200_000, true), effect(falling, -900_000, -900_000, true), effect(bench, 50_000, 50_000, false)],
    playerValues: [{ playerId: captain.player_id, normalEffect: 100_000 }, { playerId: falling.player_id, normalEffect: -900_000 }, { playerId: bench.player_id, normalEffect: 50_000 }, { playerId: unowned, normalEffect: 70_000 }],
  };
  return { settlement, payload, captain: captain.player_id, falling: falling.player_id, bench: bench.player_id, unowned };
}

const reader = (w: World) => ({
  value: async (id: string) => Number((await w.q<{ v: string }>("select marketfoot_value v from players where id=$1", [id]))[0].v),
  budget: async () => Number((await w.q<{ b: string }>("select budget b from gamer_finances where gamer_id=$1", [GAMER]))[0].b),
  squad: async () => Number((await w.q<{ v: string }>("select sum(p.marketfoot_value) v from squad_members sm join players p on p.id=sm.player_id where sm.squad_id=$1", [w.squadId]))[0].v),
  sidebar: async () => { const [r] = await w.q<{ total_wealth: string }>("select total_wealth from current_standings() where gamer_id=$1", [GAMER]); return r ? Number(r.total_wealth) : null; },
  table: async (period: string) => Number((await w.q<{ total_wealth: string }>("select total_wealth from ranking_core($1,'general',$2,34) where gamer_id=$3", [w.season, period, GAMER]))[0].total_wealth),
  amis: async () => Number((await w.q<{ total_wealth: string }>("select total_wealth from read_rankings($1,'general','all',34,'',1) where gamer_id=$2", [w.season, GAMER]))[0].total_wealth),
});

test("primes move values, the total follows everywhere, and a rollback restores everything", async () => {
  const db = await bootDb();
  try {
    const w = await seedWorld(db), r = reader(w), p = await prepare(db, w);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [GAMER]);
    const budget = await r.budget(), values = await w.q("select id,marketfoot_value,real_value from players order by id");
    assert.equal(await r.sidebar(), null, "no ranking before the first settlement");
    await db.query("select commit_matchday_settlement($1,$2,$3::jsonb)", [ADMIN, p.settlement, JSON.stringify(p.payload)]);

    assert.equal(await r.value(p.captain), 1_100_000, "the captain's x2 stays out of his value");
    assert.equal(await r.value(p.bench), 1_050_000, "a substitute's value moves too");
    assert.equal(await r.value(p.unowned), 1_070_000, "and so does a player nobody owns");
    assert.equal(await r.value(p.falling), 500_000, "a fall stops at the floor");
    assert.equal(await r.budget(), budget - 700_000, "budget change = starters' earnings, the bench pays nothing");
    const total = budget - 700_000 + 19_000_000 + 100_000 + 50_000 - 500_000;
    assert.equal(await r.squad() + await r.budget(), total);
    assert.equal(await r.table("day"), total, "stored snapshot");
    for (const read of [r.sidebar(), r.table("all"), r.amis()]) assert.equal(await read, total);

    // A transfer or the Mercato changes the values or the budget: the ranking shows it at once, the matchday view does not.
    await db.query("update players set marketfoot_value=marketfoot_value+30000 where id=$1", [p.bench]);
    await db.query("update gamer_finances set budget=budget-10000 where gamer_id=$1", [GAMER]);
    for (const read of [r.sidebar(), r.table("all"), r.amis()]) assert.equal(await read, total + 20_000);
    assert.equal(await r.table("day"), total);
    await db.query("update players set marketfoot_value=marketfoot_value-30000 where id=$1", [p.bench]);
    await db.query("update gamer_finances set budget=budget+10000 where gamer_id=$1", [GAMER]);

    await db.query("select rollback_matchday_settlement($1,$2,'Value rollback check')", [ADMIN, p.settlement]);
    assert.deepEqual(await w.q("select id,marketfoot_value,real_value from players order by id"), values, "every value is back, floor included");
    assert.equal(await r.budget(), budget);
  } finally { await db.close(); }
});

test("the first-settlement correction moves values and blocked money once, and refuses a second run", async () => {
  const db = await bootDb();
  try {
    const w = await seedWorld(db), r = reader(w), p = await prepare(db, w);
    await db.query("select commit_matchday_settlement($1,$2,$3::jsonb)", [ADMIN, p.settlement, JSON.stringify(p.payload)]);
    const expected = { squad: await r.squad(), budget: await r.budget() };
    // Rebuild the state left by the old rules: values untouched, part of the money blocked.
    await db.query("update players p set marketfoot_value=h.previous_value from player_value_history h where h.player_id=p.id and h.value_kind='marketfoot_value' and h.settlement_id=$1", [p.settlement]);
    await db.query("delete from player_value_history where value_kind='marketfoot_value' and settlement_id=$1", [p.settlement]);
    await db.query("update gamer_finances set budget=budget-60000,blocked_account=60000 where gamer_id=$1", [GAMER]);
    await db.query("update ranking_snapshots set squad_value=19000000,budget=budget-60000,locked_account=60000,total_wealth=19000000+budget where gamer_id=$1", [GAMER]);

    await db.query("update gamer_finances set budget=budget+1 where gamer_id=$1", [GAMER]);
    await assert.rejects(planCorrection(w.q), /moved since the settlement/);
    await db.query("update gamer_finances set budget=budget-1 where gamer_id=$1", [GAMER]);

    await db.query("begin");
    await applyCorrection(w.q, await planCorrection(w.q));
    await db.query("commit");
    assert.deepEqual({ squad: await r.squad(), budget: await r.budget() }, expected);
    assert.equal(await r.sidebar(), expected.squad + expected.budget);
    const [ledger] = await w.q<{ budget_delta: string; locked_account_delta: string }>("select budget_delta,locked_account_delta from financial_ledger where event_type='admin_correction'");
    assert.deepEqual([Number(ledger.budget_delta), Number(ledger.locked_account_delta)], [60_000, -60_000]);
    await assert.rejects(planCorrection(w.q), /already moved/);
  } finally { await db.close(); }
});
