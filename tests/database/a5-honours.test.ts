// A5 · Honours are awarded when their period ends (PRD §16.1): matchday badges at each settlement, the first-half
// ranking when the last first-half matchday settles, season rankings at "Terminer la saison". Rollback removes the
// honours of the rolled-back settlement; re-settling re-awards them once; season end never double-counts.
import test from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { ADMIN, GAMER, bootDb, seedWorld } from "../helpers/db";

let db: PGlite; let w: Awaited<ReturnType<typeof seedWorld>>;
test.before(async () => { db = await bootDb(); w = await seedWorld(db); });

type Honour = { gamer_id: string; category: string; rank: number; points: number; matchday_id: string | null; settlement_id: string | null; period: string };
const honours = (where = "true", params: unknown[] = []) =>
  w.q<Honour>(`select gamer_id,category,rank,points,matchday_id,settlement_id,period from gamer_honours where ${where} order by category,gamer_id`, params);

/** Closes a matchday (snapshots are frozen) and returns GAMER's starter and bench snapshots. */
async function closeDay(day: string) {
  const fixture = (await w.q<{ id: string }>("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at) values($1,$2,$3,now()+interval '1 day') returning id", [day, w.clubs[0], w.clubs[1]]))[0].id;
  await db.query("update matches set kickoff_at=now()-interval '1 minute' where id=$1", [fixture]);
  await db.query("select admin_transition_matchday($1,$2,'mercado')", [ADMIN, day]);
  await db.query("select admin_transition_matchday($1,$2,'closed')", [ADMIN, day]);
  const starter = (await w.q<{ id: string; player_id: string }>("select id,player_id from matchday_squad_snapshots where gamer_id=$1 and matchday_id=$2 and is_starter order by id limit 1", [GAMER, day]))[0];
  const bench = (await w.q<{ id: string; player_id: string }>("select id,player_id from matchday_squad_snapshots where gamer_id=$1 and matchday_id=$2 and not is_starter order by id limit 1", [GAMER, day]))[0];
  assert.ok(starter && bench, "the lineup produces starter and bench snapshots");
  return { starter, bench };
}

/** Money only on the starter snapshot (A1); the bench prime is tallied but moves nothing. */
function payload(s: { starter: { id: string; player_id: string }; bench: { id: string; player_id: string } }, starterPrime: number, benchPrime: number, prediction = 0) {
  const effects = [];
  if (starterPrime) effects.push({ snapshotId: s.starter.id, gamerId: GAMER, playerId: s.starter.player_id, normalEffect: starterPrime, captainAdjustment: 0, gamerEffect: starterPrime, budgetDelta: starterPrime * 0.7, lockedAccountDelta: starterPrime * 0.3, calculation: { isStarter: true } });
  if (benchPrime) effects.push({ snapshotId: s.bench.id, gamerId: GAMER, playerId: s.bench.player_id, normalEffect: benchPrime, captainAdjustment: 0, gamerEffect: benchPrime, budgetDelta: 0, lockedAccountDelta: 0, calculation: { isStarter: false, bench: true } });
  const predictions = prediction ? [{ gamerId: GAMER, eligible: 1, correct: 1, resultPct: 100, averagePct: 100, x: 1, rawG: prediction, earnings: prediction, budgetDelta: prediction * 0.7, lockedAccountDelta: prediction * 0.3 }] : [];
  return JSON.stringify({ effects, playerValues: effects.map((e) => ({ playerId: e.playerId, normalEffect: e.normalEffect })), predictions });
}

async function settle(day: string, version: string, body: string) {
  const id = (await w.q<{ id: string }>("insert into matchday_settlements(matchday_id,rules_version,requested_by) values($1,$2,$3) returning id", [day, version, ADMIN]))[0].id;
  await db.query("select commit_matchday_settlement($1,$2,$3::jsonb)", [ADMIN, id, body]);
  return id;
}

let md1: { starter: { id: string; player_id: string }; bench: { id: string; player_id: string } };

test("a settlement awards the matchday badges at once, from the active Barèmes", async () => {
  const pick = (position: string, count: number) => w.squad.filter((p) => p.position === position).slice(0, count).map((p) => p.id);
  const starters = [...pick("GK", 1), ...pick("DF", 4), ...pick("MF", 3), ...pick("FW", 3)];
  await db.query("select update_squad_lineup($1,$2::uuid[],$3,$4)", [GAMER, starters, starters[0], w.day]);
  md1 = await closeDay(w.day);
  // Barèmes override: matchday primes 1st = 77 points.
  await db.query("insert into rules_settings(version,settings,is_active) values(41,'{\"honours\":{\"matchday_primes\":{\"1\":77,\"2\":1,\"3\":1,\"10\":1,\"20\":1,\"30\":1,\"50\":1,\"100\":1}}}',true)");

  const s1 = await settle(w.day, "a5-1", payload(md1, 100000, 321000, 5000));
  const rows = await honours("settlement_id=$1", [s1]);
  assert.deepEqual(rows.map((r) => [r.gamer_id, r.category, r.rank, r.points, r.matchday_id, r.period]), [
    [GAMER, "matchday_predictions", 1, 5, w.day, "matchday"],
    [GAMER, "matchday_primes", 1, 77, w.day, "matchday"],
  ]);
  assert.equal((await honours("period<>'matchday'")).length, 0, "no period honours before the period ends");
  await db.query("update rules_settings set is_active=false");

  // Idempotent: awarding again or re-committing the same settlement adds nothing.
  const [again] = await w.q<{ n: number }>("select public.award_matchday_honours($1) n", [s1]);
  assert.equal(again.n, 0);
  await db.query("select commit_matchday_settlement($1,$2,$3::jsonb)", [ADMIN, s1, payload(md1, 100000, 321000, 5000)]);
  assert.equal((await honours()).length, 2);

  // Rollback removes the settlement's honours.
  await db.query("select rollback_matchday_settlement($1,$2,'A5 rollback')", [ADMIN, s1]);
  assert.equal((await honours()).length, 0, "rollback removes the matchday badges");
  const [audit] = await w.q<{ after_state: { honoursRemoved: number } }>("select after_state from admin_audit_log where action='settlement.rollback' and entity_id=$1", [s1]);
  assert.equal(audit.after_state.honoursRemoved, 2);

  // Re-settling re-awards them once, with the fallback PRD points.
  const s1b = await settle(w.day, "a5-1b", payload(md1, 100000, 321000, 5000));
  const again2 = await honours();
  assert.equal(again2.length, 2, "no duplicates after re-settle");
  assert.ok(again2.every((r) => r.settlement_id === s1b));
  assert.equal(again2.find((r) => r.category === "matchday_primes")?.points, 15);
});

test("matchday primes honours count starter primes only; first-half honours land when the last first-half matchday settles", async () => {
  const day16 = (await w.q<{ id: string }>("insert into matchdays(season_id,number,status) values($1,16,'open') returning id", [w.season]))[0].id;
  const s16 = await settle(day16, "a5-16", payload(await closeDay(day16), 20000, 0));
  assert.equal((await honours("category='first_half'")).length, 0, "MD16 does not close the first half");
  assert.equal((await honours("settlement_id=$1", [s16])).length, 1);

  const day17 = (await w.q<{ id: string }>("insert into matchdays(season_id,number,status) values($1,17,'open') returning id", [w.season]))[0].id;
  const snaps17 = await closeDay(day17);
  // Only a bench prime this matchday: it carries no money and no matchday primes badge.
  const s17 = await settle(day17, "a5-17", payload(snaps17, 0, 900000));
  const day17Rows = await honours("settlement_id=$1", [s17]);
  assert.equal(day17Rows.filter((r) => r.category === "matchday_primes").length, 0, "bench primes earn no matchday badge");
  const firstHalf = day17Rows.filter((r) => r.category === "first_half");
  assert.ok(firstHalf.length >= 1, "first-half honours are awarded at MD17");
  const [snap] = await w.q<{ general_rank: number }>("select general_rank from ranking_snapshots where settlement_id=$1 and gamer_id=$2", [s17, GAMER]);
  const mine = firstHalf.find((r) => r.gamer_id === GAMER);
  if (snap.general_rank <= 3) assert.equal(mine?.rank, snap.general_rank);
  assert.ok(firstHalf.every((r) => r.period === "first" && r.matchday_id === null));

  // Rolling back MD17 removes the first-half award; re-settling awards it once.
  await db.query("select rollback_matchday_settlement($1,$2,'A5 MD17')", [ADMIN, s17]);
  assert.equal((await honours("category='first_half'")).length, 0);
  const s17b = await settle(day17, "a5-17b", payload(snaps17, 0, 900000));
  const back = await honours("category='first_half'");
  assert.equal(back.length, firstHalf.length);
  assert.ok(back.every((r) => r.settlement_id === s17b));
});

test("season finish awards the season rankings without double-counting matchday or first-half honours", async () => {
  const before = await honours();
  const [fin] = await w.q<{ n: number }>("select public.admin_finish_season($1,$2) n", [ADMIN, w.season]);
  assert.ok(fin.n >= 1);
  const after = await honours();
  const strip = (rows: Honour[]) => rows.filter((r) => r.period !== "season").map((r) => JSON.stringify(r)).sort();
  assert.deepEqual(strip(after), strip(before), "matchday and first-half honours are unchanged");

  const season = after.filter((r) => r.period === "season");
  const primes = season.filter((r) => r.category === "primes");
  // Season primes = starter primes only: MD1 100 000 + MD16 20 000 (the 321 000 and 900 000 bench primes do not count).
  assert.deepEqual(primes.map((r) => [r.gamer_id, r.rank, r.points]), [[GAMER, 1, 70]]);
  const predictions = season.filter((r) => r.category === "predictions");
  assert.deepEqual(predictions.map((r) => [r.gamer_id, r.rank]), [[GAMER, 1]], "only non-reversed prediction results count");
  assert.ok(season.some((r) => r.category === "overall" && r.gamer_id === GAMER));

  // Awarding the season again changes nothing.
  const [again] = await w.q<{ n: number }>("select public.award_season_honours($1) n", [w.season]);
  assert.equal(again.n, 0);
  const [{ total }] = await w.q<{ total: string }>("select sum(points) total from gamer_honours where gamer_id=$1", [GAMER]);
  const expected = after.filter((r) => r.gamer_id === GAMER).reduce((sum, r) => sum + Number(r.points), 0);
  assert.equal(Number(total), expected);
});
