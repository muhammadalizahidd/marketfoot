import test from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { ADMIN, GAMER, GAMER2, bootDb, seedWorld } from "../helpers/db";

// A3 (PRD §6.2): a squad built while the matchday is frozen plays only from the next matchday.
let db: PGlite; let w: Awaited<ReturnType<typeof seedWorld>>;
test.before(async () => { db = await bootDb(); w = await seedWorld(db); });

const snapshots = async (day: string, gamer: string) =>
  Number((await w.q<{ n: string }>("select count(*) n from matchday_squad_snapshots where matchday_id=$1 and gamer_id=$2", [day, gamer]))[0].n);
const activation = async (gamer: string) =>
  (await w.q<{ a: string | null }>("select activation_matchday_id a from squads where gamer_id=$1", [gamer]))[0].a;

test("a squad created during the freeze gets no snapshot and no primes for that matchday, and plays the next one", async () => {
  // GAMER built the squad while matchday 1 was open and not frozen: active from matchday 1.
  assert.equal(await activation(GAMER), w.day);

  const day2 = (await w.q<{ id: string }>("insert into matchdays(season_id,number,status) values($1,2,'draft') returning id", [w.season]))[0].id;
  // A fixture kicks off within the hour: matchday 1 is frozen (2-hour rule).
  await db.query("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at) values($1,$2,$3,now()+interval '1 hour')", [w.day, w.clubs[0], w.clubs[1]]);

  const budget = Number((await w.q<{ v: string }>("select public.provision_initial_finance($1) v", [GAMER2]))[0].v);
  await db.query("select create_initial_squad($1,'Squad Late',$2::jsonb,$3)", [GAMER2, JSON.stringify(w.squad.map((p) => ({ playerId: p.id, acquiredValue: 1000000 }))), budget]);
  assert.equal(await activation(GAMER2), day2, "a squad built during the freeze is activated on the next matchday");

  await db.query("select public.admin_transition_matchday($1,$2,'mercado')", [ADMIN, w.day]);
  await db.query("select public.admin_transition_matchday($1,$2,'closed')", [ADMIN, w.day]);
  assert.equal(await snapshots(w.day, GAMER), 19, "the active squad is frozen into matchday 1");
  assert.equal(await snapshots(w.day, GAMER2), 0, "the late squad is held back from matchday 1");

  // Primes are paid from snapshots only: GAMER2 cannot be credited for matchday 1.
  const settlement = (await w.q<{ id: string }>("insert into matchday_settlements(matchday_id,rules_version,requested_by) values($1,'v3.2.0',$2) returning id", [w.day, ADMIN]))[0].id;
  const [snap] = await w.q<{ id: string; player_id: string }>("select id,player_id from matchday_squad_snapshots where matchday_id=$1 and gamer_id=$2 limit 1", [w.day, GAMER]);
  const effect = (gamerId: string) => ({ snapshotId: snap.id, gamerId, playerId: snap.player_id, normalEffect: 100000, captainAdjustment: 0, gamerEffect: 100000, budgetDelta: 70000, lockedAccountDelta: 30000, calculation: {} });
  await assert.rejects(
    db.query("select commit_matchday_settlement($1,$2,$3::jsonb)", [ADMIN, settlement, JSON.stringify({ effects: [effect(GAMER2)], playerValues: [] })]),
    /INVALID_SNAPSHOT/,
  );
  await db.query("select commit_matchday_settlement($1,$2,$3::jsonb)", [ADMIN, settlement, JSON.stringify({ effects: [effect(GAMER)], playerValues: [{ playerId: snap.player_id, normalEffect: 100000 }] })]);
  const [paid] = await w.q<{ n: string }>("select count(*) n from settlement_gamer_effects where settlement_id=$1 and gamer_id=$2", [settlement, GAMER2]);
  assert.equal(Number(paid.n), 0, "no primes for the late squad on matchday 1");
  const [ledger] = await w.q<{ n: string }>("select count(*) n from financial_ledger where gamer_id=$1 and event_type='matchday_settlement'", [GAMER2]);
  assert.equal(Number(ledger.n), 0);
  const [gamerPaid] = await w.q<{ n: string }>("select count(*) n from settlement_gamer_effects where settlement_id=$1 and gamer_id=$2", [settlement, GAMER]);
  assert.equal(Number(gamerPaid.n), 1);

  // Matchday 2: both squads are frozen in.
  await db.query("select public.admin_transition_matchday($1,$2,'open')", [ADMIN, day2]);
  await db.query("select public.admin_transition_matchday($1,$2,'mercado')", [ADMIN, day2]);
  await db.query("select public.admin_transition_matchday($1,$2,'closed')", [ADMIN, day2]);
  assert.equal(await snapshots(day2, GAMER2), 19, "the late squad plays from matchday 2");
  assert.equal(await snapshots(day2, GAMER), 19);
});

test("a squad rebuilt while a matchday is in Mercato waits for the next one", async () => {
  const day3 = (await w.q<{ id: string }>("insert into matchdays(season_id,number,status) values($1,3,'open') returning id", [w.season]))[0].id;
  await db.query("insert into matchdays(season_id,number,status) values($1,4,'draft')", [w.season]);
  await db.query("select public.admin_transition_matchday($1,$2,'mercado')", [ADMIN, day3]);
  // Simulate an account reset (empty squad) and a rebuild during matchday 3's Mercato.
  await db.query("delete from squad_members where squad_id=(select id from squads where gamer_id=$1)", [GAMER2]);
  await db.query("update gamer_finances set budget=(select public.initial_budget_value()) where gamer_id=$1", [GAMER2]);
  const budget = Number((await w.q<{ b: string }>("select budget b from gamer_finances where gamer_id=$1", [GAMER2]))[0].b);
  await db.query("select create_initial_squad($1,'Squad Late',$2::jsonb,$3)", [GAMER2, JSON.stringify(w.squad.map((p) => ({ playerId: p.id, acquiredValue: 1000000 }))), budget]);
  const [day4] = await w.q<{ id: string }>("select id from matchdays where season_id=$1 and number=4", [w.season]);
  assert.equal(await activation(GAMER2), day4.id);
  await db.query("select public.admin_transition_matchday($1,$2,'closed')", [ADMIN, day3]);
  assert.equal(await snapshots(day3, GAMER2), 0);
  assert.equal(await snapshots(day3, GAMER), 19);
});
