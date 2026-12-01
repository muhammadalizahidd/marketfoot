import test from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { ADMIN, GAMER, GAMER2, bootDb, seedWorld } from "../helpers/db";

// A3 (PRD §6.2): a squad built while the matchday is frozen plays only from the next matchday.
// Primes, bonus and prediction pay-outs are computed from matchday_squad_snapshots only
// (commit_matchday_settlement rejects any effect without a snapshot of that matchday and gamer: INVALID_SNAPSHOT),
// so "no snapshot row" is the guarantee that a held-back squad earns nothing for that matchday.
let db: PGlite; let w: Awaited<ReturnType<typeof seedWorld>>;
test.before(async () => { db = await bootDb(); w = await seedWorld(db); });

type World = Awaited<ReturnType<typeof seedWorld>>;
const snapshotsOf = async (world: World, day: string, gamer: string) =>
  Number((await world.q<{ n: string }>("select count(*) n from matchday_squad_snapshots where matchday_id=$1 and gamer_id=$2", [day, gamer]))[0].n);
const activationOf = async (world: World, gamer: string) =>
  (await world.q<{ id: string | null; season: string | null; n: number | null }>("select activation_matchday_id id, activation_season_id season, activation_matchday_number n from squads where gamer_id=$1", [gamer]))[0];
const buildSquad = async (database: PGlite, world: World, gamer: string) => {
  const budget = Number((await world.q<{ v: string }>("select public.provision_initial_finance($1) v", [gamer]))[0].v);
  await database.query("select create_initial_squad($1,'Squad Late',$2::jsonb,$3)", [gamer, JSON.stringify(world.squad.map((p) => ({ playerId: p.id, acquiredValue: 1000000 }))), budget]);
};

test("a squad created during the freeze gets no snapshot and no primes for that matchday, and plays the next one", async () => {
  // GAMER built the squad while matchday 1 was open and not frozen: active from matchday 1.
  assert.deepEqual(await activationOf(w, GAMER), { id: w.day, season: w.season, n: 1 });

  const day2 = (await w.q<{ id: string }>("insert into matchdays(season_id,number,status) values($1,2,'draft') returning id", [w.season]))[0].id;
  // A fixture kicks off within the hour: matchday 1 is frozen (2-hour rule).
  await db.query("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at) values($1,$2,$3,now()+interval '1 hour')", [w.day, w.clubs[0], w.clubs[1]]);

  await buildSquad(db, w, GAMER2);
  assert.deepEqual(await activationOf(w, GAMER2), { id: day2, season: w.season, n: 2 }, "a squad built during the freeze is activated on the next matchday");

  await db.query("select public.admin_transition_matchday($1,$2,'mercado')", [ADMIN, w.day]);
  await db.query("select public.admin_transition_matchday($1,$2,'closed')", [ADMIN, w.day]);
  assert.equal(await snapshotsOf(w, w.day, GAMER), 19, "the active squad is frozen into matchday 1");
  assert.equal(await snapshotsOf(w, w.day, GAMER2), 0, "the late squad is held back from matchday 1: nothing a settlement could pay");

  // The active squad is still paid normally from its own snapshot.
  const settlement = (await w.q<{ id: string }>("insert into matchday_settlements(matchday_id,rules_version,requested_by) values($1,'v3.2.0',$2) returning id", [w.day, ADMIN]))[0].id;
  const [snap] = await w.q<{ id: string; player_id: string }>("select id,player_id from matchday_squad_snapshots where matchday_id=$1 and gamer_id=$2 order by id limit 1", [w.day, GAMER]);
  // No line-up was saved in this world, so every snapshot is a substitute; make this one a starter so it may carry money (A1).
  await db.query("update matchday_squad_snapshots set is_starter=true where id=$1", [snap.id]);
  const effect = { snapshotId: snap.id, gamerId: GAMER, playerId: snap.player_id, normalEffect: 100000, captainAdjustment: 0, gamerEffect: 100000, budgetDelta: 70000, lockedAccountDelta: 30000, calculation: {} };
  await db.query("select commit_matchday_settlement($1,$2,$3::jsonb)", [ADMIN, settlement, JSON.stringify({ effects: [effect], playerValues: [{ playerId: snap.player_id, normalEffect: 100000 }] })]);
  const [gamerPaid] = await w.q<{ n: string }>("select count(*) n from settlement_gamer_effects where settlement_id=$1 and gamer_id=$2", [settlement, GAMER]);
  assert.equal(Number(gamerPaid.n), 1);

  // Matchday 2: both squads are frozen in.
  await db.query("select public.admin_transition_matchday($1,$2,'open')", [ADMIN, day2]);
  await db.query("select public.admin_transition_matchday($1,$2,'mercado')", [ADMIN, day2]);
  await db.query("select public.admin_transition_matchday($1,$2,'closed')", [ADMIN, day2]);
  assert.equal(await snapshotsOf(w, day2, GAMER2), 19, "the late squad plays from matchday 2");
  assert.equal(await snapshotsOf(w, day2, GAMER), 19);
});

test("a squad rebuilt while a matchday is in Mercato waits for the next one", async () => {
  const day3 = (await w.q<{ id: string }>("insert into matchdays(season_id,number,status) values($1,3,'open') returning id", [w.season]))[0].id;
  await db.query("insert into matchdays(season_id,number,status) values($1,4,'draft')", [w.season]);
  await db.query("select public.admin_transition_matchday($1,$2,'mercado')", [ADMIN, day3]);
  // Simulate an account reset (empty squad) and a rebuild during matchday 3's Mercato.
  await db.query("select public.admin_reset_manager($1,$2)", [ADMIN, GAMER2]);
  const budget = Number((await w.q<{ b: string }>("select budget b from gamer_finances where gamer_id=$1", [GAMER2]))[0].b);
  await db.query("select create_initial_squad($1,'Squad Late',$2::jsonb,$3)", [GAMER2, JSON.stringify(w.squad.map((p) => ({ playerId: p.id, acquiredValue: 1000000 }))), budget]);
  const [day4] = await w.q<{ id: string }>("select id from matchdays where season_id=$1 and number=4", [w.season]);
  assert.deepEqual(await activationOf(w, GAMER2), { id: day4.id, season: w.season, n: 4 });
  await db.query("select public.admin_transition_matchday($1,$2,'closed')", [ADMIN, day3]);
  assert.equal(await snapshotsOf(w, day3, GAMER2), 0);
  assert.equal(await snapshotsOf(w, day3, GAMER), 19);
});

test("the hold-back works when the next matchday row does not exist yet, and a held-back captaincy is not counted", async () => {
  // Fresh world: the season only has matchday 1 (matchdays are created on demand from the admin Saisie screen).
  const db2 = await bootDb(); const w2 = await seedWorld(db2);
  // Freeze matchday 1 with a fixture that involves none of the squad's clubs, so the lineup below is not TEAM_FROZEN.
  const otherClub = (await w2.q<{ id: string }>("insert into clubs(name,short_name) values('Club X','CX') returning id"))[0].id;
  await db2.query("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at) values($1,$2,$3,now()+interval '1 hour')", [w2.day, w2.clubs[5], otherClub]);

  await buildSquad(db2, w2, GAMER2);
  assert.deepEqual(await activationOf(w2, GAMER2), { id: null, season: w2.season, n: 2 }, "the activation number is stored even without a matchday 2 row");

  // The late squad sets a lineup and a captain while matchday 1 is the current matchday.
  const pick = (position: string, count: number) => w2.squad.filter((p) => p.position === position).slice(0, count).map((p) => p.id);
  const starters = [...pick("GK", 1), ...pick("DF", 4), ...pick("MF", 3), ...pick("FW", 3)];
  const captain = starters[starters.length - 1];
  await db2.query("select update_squad_lineup($1,$2::uuid[],$3,$4)", [GAMER2, starters, captain, w2.day]);
  const [late] = await w2.q<{ id: string }>("select id from squads where gamer_id=$1", [GAMER2]);
  const [captaincies] = await w2.q<{ n: string }>("select count(*) n from captain_assignments where squad_id=$1", [late.id]);
  assert.equal(Number(captaincies.n), 0, "no captain_assignments row for a matchday the squad does not play");
  const [lineup] = await w2.q<{ starters: string; captains: string }>("select count(*) filter (where is_starter) starters, count(*) filter (where is_captain) captains from squad_members where squad_id=$1", [late.id]);
  assert.deepEqual([Number(lineup.starters), Number(lineup.captains)], [11, 1], "the lineup itself is saved and carries to matchday 2");

  // The active squad still records its captaincy as before.
  await db2.query("select update_squad_lineup($1,$2::uuid[],$3,$4)", [GAMER, starters, captain, w2.day]);
  const [activeCaptaincies] = await w2.q<{ n: string }>("select count(*) n from captain_assignments where squad_id=$1 and matchday_id=$2", [w2.squadId, w2.day]);
  assert.equal(Number(activeCaptaincies.n), 1);

  // The admin creates matchday 2 only afterwards, then closes matchday 1.
  const day2 = (await w2.q<{ id: string }>("insert into matchdays(season_id,number,status) values($1,2,'draft') returning id", [w2.season]))[0].id;
  await db2.query("select public.admin_transition_matchday($1,$2,'mercado')", [ADMIN, w2.day]);
  await db2.query("select public.admin_transition_matchday($1,$2,'closed')", [ADMIN, w2.day]);
  assert.equal(await snapshotsOf(w2, w2.day, GAMER2), 0, "the late squad is held back from matchday 1");
  assert.equal(await snapshotsOf(w2, w2.day, GAMER), 19);

  await db2.query("select public.admin_transition_matchday($1,$2,'open')", [ADMIN, day2]);
  await db2.query("select public.admin_transition_matchday($1,$2,'mercado')", [ADMIN, day2]);
  await db2.query("select public.admin_transition_matchday($1,$2,'closed')", [ADMIN, day2]);
  assert.equal(await snapshotsOf(w2, day2, GAMER2), 19, "the late squad plays from matchday 2");
  const [captainSnap] = await w2.q<{ n: string }>("select count(*) n from matchday_squad_snapshots where matchday_id=$1 and gamer_id=$2 and is_captain and player_id=$3", [day2, GAMER2, captain]);
  assert.equal(Number(captainSnap.n), 1, "the captain chosen while held back is the matchday 2 captain");
  await db2.close();
});
