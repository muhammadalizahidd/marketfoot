// A5 · Honours are awarded when their period ends (PRD §16.1): matchday badges at each settlement, the first-half
// ranking when the last first-half matchday settles, season rankings at "Terminer la saison". Rollback removes the
// honours of the rolled-back settlement; re-settling re-awards them once; season end never double-counts.
import test from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { ADMIN, GAMER, GAMER2, bootDb, seedWorld } from "../helpers/db";

let db: PGlite; let w: Awaited<ReturnType<typeof seedWorld>>;
type Snap = { id: string; player_id: string };
type Snaps = { starter: Snap; bench: Snap };

const pick = (position: string, count: number) => w.squad.filter((p) => p.position === position).slice(0, count).map((p) => p.id);

test.before(async () => {
  db = await bootDb(); w = await seedWorld(db);
  // A second manager owns the same players, so the Primes ranking has a real competitor (A1: only starters count).
  const budget = Number((await w.q<{ b: string }>("select budget b from gamer_finances where gamer_id=$1", [GAMER2]))[0].b);
  await db.query("select create_initial_squad($1,'Squad B',$2::jsonb,$3)", [GAMER2, JSON.stringify(w.squad.map((p) => ({ playerId: p.id, acquiredValue: 1000000 }))), budget]);
  const starters = [...pick("GK", 1), ...pick("DF", 4), ...pick("MF", 3), ...pick("FW", 3)];
  for (const gamer of [GAMER, GAMER2]) await db.query("select update_squad_lineup($1,$2::uuid[],$3,$4)", [gamer, starters, starters[0], w.day]);
});

type Honour = { gamer_id: string; category: string; rank: number; points: number; matchday_id: string | null; settlement_id: string | null; period: string };
const honours = (where = "true", params: unknown[] = []) =>
  w.q<Honour>(`select gamer_id,category,rank,points,matchday_id,settlement_id,period from gamer_honours where ${where} order by category,gamer_id`, params);
const points = async (category: string, rank: number) => Number((await w.q<{ p: number }>("select public.honours_points($1,$2) p", [category, rank]))[0].p);

async function snapsOf(gamer: string, day: string): Promise<Snaps> {
  const starter = (await w.q<Snap>("select id,player_id from matchday_squad_snapshots where gamer_id=$1 and matchday_id=$2 and is_starter order by id limit 1", [gamer, day]))[0];
  const bench = (await w.q<Snap>("select id,player_id from matchday_squad_snapshots where gamer_id=$1 and matchday_id=$2 and not is_starter order by id limit 1", [gamer, day]))[0];
  assert.ok(starter && bench, "the lineup produces starter and bench snapshots");
  return { starter, bench };
}

/** Closes a matchday (snapshots are frozen) and returns each manager's starter and bench snapshots. */
async function closeDay(day: string) {
  const fixture = (await w.q<{ id: string }>("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at) values($1,$2,$3,now()+interval '1 day') returning id", [day, w.clubs[0], w.clubs[1]]))[0].id;
  await db.query("update matches set kickoff_at=now()-interval '1 minute' where id=$1", [fixture]);
  await db.query("select admin_transition_matchday($1,$2,'mercado')", [ADMIN, day]);
  await db.query("select admin_transition_matchday($1,$2,'closed')", [ADMIN, day]);
  return { [GAMER]: await snapsOf(GAMER, day), [GAMER2]: await snapsOf(GAMER2, day) };
}

type Line = { gamer: string; snaps: Snaps; starter?: number; bench?: number; prediction?: number };
/** Money only on the starter snapshot (A1); the bench prime is tallied but moves nothing. */
function payload(lines: Line[]) {
  const effects = [];
  const predictions = [];
  for (const { gamer, snaps, starter = 0, bench = 0, prediction = 0 } of lines) {
    if (starter) effects.push({ snapshotId: snaps.starter.id, gamerId: gamer, playerId: snaps.starter.player_id, normalEffect: starter, captainAdjustment: 0, gamerEffect: starter, budgetDelta: starter * 0.7, lockedAccountDelta: starter * 0.3, calculation: { isStarter: true } });
    if (bench) effects.push({ snapshotId: snaps.bench.id, gamerId: gamer, playerId: snaps.bench.player_id, normalEffect: bench, captainAdjustment: 0, gamerEffect: bench, budgetDelta: 0, lockedAccountDelta: 0, calculation: { isStarter: false, bench: true } });
    if (prediction) predictions.push({ gamerId: gamer, eligible: 1, correct: 1, resultPct: 100, averagePct: 100, x: 1, rawG: prediction, earnings: prediction, budgetDelta: prediction * 0.7, lockedAccountDelta: prediction * 0.3 });
  }
  // One value row per player (both managers own the same players).
  const values = new Map<string, number>();
  for (const e of effects) values.set(e.playerId, (values.get(e.playerId) ?? 0) + e.normalEffect);
  return JSON.stringify({ effects, playerValues: [...values].map(([playerId, normalEffect]) => ({ playerId, normalEffect })), predictions });
}

async function settle(day: string, version: string, body: string) {
  const id = (await w.q<{ id: string }>("insert into matchday_settlements(matchday_id,rules_version,requested_by) values($1,$2,$3) returning id", [day, version, ADMIN]))[0].id;
  await db.query("select commit_matchday_settlement($1,$2,$3::jsonb)", [ADMIN, id, body]);
  return id;
}

async function honoursCard(day: number, gamer: string) {
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [gamer]);
  const rows = await w.q<{ metric: string; value: string }>("select metric,value from read_matchday_cards($1,$2,$3)", [w.season, day, gamer]);
  await db.query("select set_config('request.jwt.claim.sub','',false)");
  return Number(rows.find((r) => r.metric === "honours")?.value);
}

test("a settlement awards the matchday badges at once, from the active Barèmes", async () => {
  const md1 = await closeDay(w.day);
  const g1 = md1[GAMER];
  // Barèmes override: matchday primes 1st = 77 points, best predictor = 8 points.
  await db.query("insert into rules_settings(version,settings,is_active) values(41,'{\"honours\":{\"matchday_primes\":{\"1\":77,\"2\":1,\"3\":1,\"10\":1,\"20\":1,\"30\":1,\"50\":1,\"100\":1},\"matchday_predictions\":{\"1\":8}}}',true)");

  const body = payload([{ gamer: GAMER, snaps: g1, starter: 100000, bench: 321000, prediction: 5000 }]);
  const s1 = await settle(w.day, "a5-1", body);
  const rows = await honours("settlement_id=$1", [s1]);
  assert.deepEqual(rows.map((r) => [r.gamer_id, r.category, r.rank, r.points, r.matchday_id, r.period]), [
    [GAMER, "matchday_predictions", 1, 8, w.day, "matchday"],
    [GAMER, "matchday_primes", 1, 77, w.day, "matchday"],
  ]);
  assert.equal((await honours("period<>'matchday'")).length, 0, "no period honours before the period ends");
  // The matchday card reads the stored badges: it agrees with the Palmarès, Barèmes override included.
  assert.equal(await honoursCard(1, GAMER), 85);
  assert.equal(await honoursCard(1, GAMER2), 0, "no starter primes, no badge on the card either");
  await db.query("update rules_settings set is_active=false");

  // Idempotent: awarding again or re-committing the same settlement adds nothing.
  const [again] = await w.q<{ n: number }>("select public.award_matchday_honours($1) n", [s1]);
  assert.equal(again.n, 0);
  await db.query("select commit_matchday_settlement($1,$2,$3::jsonb)", [ADMIN, s1, body]);
  assert.equal((await honours()).length, 2);

  // Rollback removes the settlement's honours.
  await db.query("select rollback_matchday_settlement($1,$2,'A5 rollback')", [ADMIN, s1]);
  assert.equal((await honours()).length, 0, "rollback removes the matchday badges");
  const [audit] = await w.q<{ after_state: { honoursRemoved: number } }>("select after_state from admin_audit_log where action='settlement.rollback' and entity_id=$1", [s1]);
  assert.equal(audit.after_state.honoursRemoved, 2);

  // Re-settling re-awards them once, with the fallback PRD points.
  const s1b = await settle(w.day, "a5-1b", body);
  const again2 = await honours();
  assert.equal(again2.length, 2, "no duplicates after re-settle");
  assert.ok(again2.every((r) => r.settlement_id === s1b));
  assert.equal(again2.find((r) => r.category === "matchday_primes")?.points, await points("matchday_primes", 1));
  assert.equal(again2.find((r) => r.category === "matchday_predictions")?.points, await points("matchday_predictions", 1));
});

test("matchday primes honours count starter primes only; first-half honours land when the last first-half matchday settles", async () => {
  const day16 = (await w.q<{ id: string }>("insert into matchdays(season_id,number,status) values($1,16,'open') returning id", [w.season]))[0].id;
  const md16 = await closeDay(day16);
  // GAMER2: a small starter prime and a huge bench prime. Counting bench rows would put GAMER2 first.
  const s16 = await settle(day16, "a5-16", payload([
    { gamer: GAMER, snaps: md16[GAMER], starter: 20000 },
    { gamer: GAMER2, snaps: md16[GAMER2], starter: 10000, bench: 5000000 },
  ]));
  assert.equal((await honours("category='first_half'")).length, 0, "MD16 does not close the first half");
  assert.deepEqual((await honours("settlement_id=$1 and category='matchday_primes'", [s16])).map((r) => [r.gamer_id, r.rank]).sort(), [[GAMER, 1], [GAMER2, 2]].sort(),
    "the matchday primes ranking ignores GAMER2's bench prime");

  const day17 = (await w.q<{ id: string }>("insert into matchdays(season_id,number,status) values($1,17,'open') returning id", [w.season]))[0].id;
  const md17 = await closeDay(day17);
  // Only a bench prime this matchday: it carries no money and no matchday primes badge.
  const body17 = payload([{ gamer: GAMER, snaps: md17[GAMER], bench: 900000 }]);
  const s17 = await settle(day17, "a5-17", body17);
  const day17Rows = await honours("settlement_id=$1", [s17]);
  assert.equal(day17Rows.filter((r) => r.category === "matchday_primes").length, 0, "bench primes earn no matchday badge");

  // First-half honours = the MD17 general ranking, every manager whose rank earns points.
  const firstHalf = day17Rows.filter((r) => r.category === "first_half");
  const ranking = await w.q<{ gamer_id: string; general_rank: number }>("select gamer_id,general_rank from ranking_snapshots where settlement_id=$1 order by gamer_id", [s17]);
  const expected = [];
  for (const r of ranking) { const p = await points("first_half", r.general_rank); if (p > 0) expected.push([r.gamer_id, r.general_rank, p]); }
  assert.ok(expected.length >= 2, "both managers are ranked in the first half");
  assert.deepEqual(firstHalf.map((r) => [r.gamer_id, r.rank, r.points]), expected);
  assert.ok(firstHalf.every((r) => r.period === "first" && r.matchday_id === null));

  // Rolling back MD17 removes the first-half award; re-settling awards it once.
  await db.query("select rollback_matchday_settlement($1,$2,'A5 MD17')", [ADMIN, s17]);
  assert.equal((await honours("category='first_half'")).length, 0);
  const s17b = await settle(day17, "a5-17b", body17);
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
  // award_season_honours still reports the overall rows only (the admin message keeps its meaning).
  const [{ v_honours }] = await w.q<{ v_honours: number }>("select (select count(*) from gamer_honours where season_id=$1 and category='overall')::int v_honours", [w.season]);
  assert.equal(Number(fin.n), v_honours);

  // Season primes = starter primes only: GAMER 100 000 + 20 000, GAMER2 10 000. With bench rows GAMER2 would lead
  // (10 000 + 5 000 000 against 120 000 + 321 000 + 900 000).
  const primes = season.filter((r) => r.category === "primes").sort((a, b) => a.rank - b.rank);
  assert.deepEqual(primes.map((r) => [r.gamer_id, r.rank, r.points]), [[GAMER, 1, await points("primes", 1)], [GAMER2, 2, await points("primes", 2)]]);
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
