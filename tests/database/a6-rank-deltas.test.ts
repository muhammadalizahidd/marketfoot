import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN, GAMER, GAMER2, bootDb, seedWorld } from "../helpers/db";

// A6 (PRD §15.1): rank-change arrows use the same period as the ranking shown.
// Three gamers (A = ADMIN, B = GAMER, C = GAMER2), settled matchdays 1, 2, 3 (first half) and 18 (first of the
// second half), matchday 19 not settled yet. Wealth snapshots drive "general"; starter effects drive "primes".
test("rank deltas per period and for Palmarès", async () => {
  const db = await bootDb();
  try {
    const { q, season, squad, squadId, day: day1 } = await seedWorld(db);
    const A = ADMIN, B = GAMER, C = GAMER2;
    const gamers = [A, B, C];
    const days: Record<number, string> = { 1: day1 };
    for (const number of [2, 3, 18, 19]) days[number] = (await q<{ id: string }>("insert into matchdays(season_id,number,status) values($1,$2,$3) returning id", [season, number, number === 19 ? "draft" : "settled"]))[0].id;

    // Wealth per gamer [A, B, C] and starter primes per gamer [A, B, C] for each settled matchday.
    const wealth: Record<number, number[]> = { 1: [300, 200, 100], 2: [200, 300, 100], 3: [200, 300, 400], 18: [500, 300, 400] };
    const primes: Record<number, number[]> = { 1: [30, 20, 10], 2: [10, 30, 20], 3: [20, 10, 30], 18: [10, 30, 20] };
    const settlements: Record<number, string> = {};
    let minute = 0;
    for (const number of [1, 2, 3, 18]) {
      minute += 10;
      const settlement = (await q<{ id: string }>(
        "insert into matchday_settlements(matchday_id,rules_version,status,requested_by,started_at,completed_at) values($1,'test','completed',$2,$3::timestamptz,$3::timestamptz) returning id",
        [days[number], ADMIN, new Date(Date.UTC(2026, 8, 1, 12, minute)).toISOString()],
      ))[0].id;
      settlements[number] = settlement;
      for (const [i, gamer] of gamers.entries()) {
        await db.query("insert into ranking_snapshots(settlement_id,matchday_id,gamer_id,total_wealth,squad_value,budget,locked_account,general_rank,earnings_rank) values($1,$2,$3,$4,0,$4,0,1,1)", [settlement, days[number], gamer, wealth[number][i]]);
        // Money-carrying effects reference a STARTER snapshot (A1 rule).
        const snapshot = (await q<{ id: string }>(
          "insert into matchday_squad_snapshots(matchday_id,squad_id,gamer_id,player_id,club_id,position,acquired_value,marketfoot_value,real_value,is_starter,is_captain) select $1,$2,$3,p.id,p.club_id,p.position,1000000,1000000,1000000,true,false from players p where p.id=$4 returning id",
          [days[number], squadId, gamer, squad[i].id],
        ))[0].id;
        await db.query("insert into settlement_player_effects(settlement_id,snapshot_id,player_id,gamer_id,normal_effect,gamer_effect,calculation) values($1,$2,$3,$4,$5,$5,'{}'::jsonb)", [settlement, snapshot, squad[i].id, gamer, primes[number][i]]);
      }
    }

    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [GAMER]);
    const read = async (metric: string, period: string, day: number) => {
      const rows = await q<{ gamer_id: string; rank: string; prev_rank: string | null }>(
        "select gamer_id, rank, prev_rank from read_ranking_table($1,$2,$3,$4,'',1,50,'rank','asc',false)", [season, metric, period, day]);
      const out: Record<string, { rank: number; delta: number | null }> = {};
      for (const row of rows) out[row.gamer_id] = { rank: Number(row.rank), delta: row.prev_rank == null ? null : Number(row.prev_rank) - Number(row.rank) };
      return out;
    };
    const deltas = (r: Record<string, { delta: number | null }>) => gamers.map((g) => r[g]?.delta ?? null);
    const ranks = (r: Record<string, { rank: number }>) => gamers.map((g) => r[g]?.rank ?? null);

    // Général, whole season: J18 compares with J3 (C1 B2 A3 -> A1 C2 B3).
    let r = await read("general", "all", 18);
    assert.deepEqual(ranks(r), [1, 3, 2]);
    assert.deepEqual(deltas(r), [2, -1, -1]);
    // Open, unsettled J19 anchors on the latest settled matchday (J18), not on itself.
    assert.deepEqual(deltas(await read("general", "all", 19)), [2, -1, -1]);
    // J3 vs J2 (B1 A2 C3 -> C1 B2 A3).
    assert.deepEqual(deltas(await read("general", "all", 3)), [-1, -1, 2]);
    // First settled matchday of the season: no arrow.
    assert.deepEqual(deltas(await read("general", "all", 1)), [null, null, null]);

    // Phase aller: honours p_day within the half; from the second half it shows the final first-half state (J3 vs J2).
    assert.deepEqual(ranks(await read("general", "first", 2)), [2, 1, 3]);
    assert.deepEqual(deltas(await read("general", "first", 2)), [-1, 1, 0]);
    assert.deepEqual(deltas(await read("general", "first", 18)), [-1, -1, 2]);
    assert.deepEqual(deltas(await read("general", "first", 1)), [null, null, null]);
    // Primes, first half, cumulative: through J2 A40 B50 C30 (B1 A2 C3), through J3 60/60/60 (tie -> id order A1 B2 C3).
    assert.deepEqual(deltas(await read("primes", "first", 3)), [1, -1, 0]);

    // Phase retour: J18 is the first matchday of the half -> no arrow.
    r = await read("primes", "second", 18);
    assert.deepEqual(ranks(r), [3, 1, 2]);
    assert.deepEqual(deltas(r), [null, null, null]);
    assert.deepEqual(deltas(await read("general", "second", 19)), [null, null, null]);

    // Journée: single-day ranking vs the previous matchday's single-day ranking.
    r = await read("primes", "day", 2); // J1 A1 B2 C3 -> J2 B1 C2 A3
    assert.deepEqual(ranks(r), [3, 1, 2]);
    assert.deepEqual(deltas(r), [-2, 1, 1]);
    assert.deepEqual(deltas(await read("primes", "day", 18)), [-1, 2, -1]); // J3 C1 A2 B3 -> J18 B1 C2 A3
    assert.deepEqual(deltas(await read("primes", "day", 1)), [null, null, null]);
    assert.deepEqual(deltas(await read("primes", "day", 19)), [null, null, null]); // unsettled day

    // Palmarès: previous rank = honours as they stood before the latest settlement (J18 at 12:40).
    await db.query("insert into gamer_honours(gamer_id,season_id,category,rank,points,awarded_at) values($1,$4,'matchday_primes',1,30,'2026-09-01T12:15Z'),($2,$4,'matchday_predictions',1,20,'2026-09-01T12:15Z'),($3,$4,'overall',1,100,'2026-09-01T13:00Z')", [C, A, B, season]);
    r = await read("honours", "all", 18); // now B100 C30 A20; before C30 A20 (B had none)
    assert.deepEqual(ranks(r), [3, 1, 2]);
    assert.deepEqual(deltas(r), [-1, null, -1]);

    // With lane A5's per-settlement honours (settlement_id), rows tied to the latest settlement are excluded.
    await db.query("alter table gamer_honours add column if not exists settlement_id uuid references matchday_settlements(id)");
    await db.query("insert into gamer_honours(gamer_id,season_id,category,rank,points,matchday_id,awarded_at,settlement_id) values($1,$2,'matchday_primes',1,50,$3,'2026-09-01T12:00Z',$4)", [A, season, days[18], settlements[18]]);
    r = await read("honours", "all", 18); // now B100 A70 C30; before C30 A20
    assert.deepEqual(ranks(r), [2, 1, 3]);
    assert.deepEqual(deltas(r), [0, null, -2]);
  } finally {
    await db.close();
  }
});
