// Per-player freeze (client, 13 Dec; docs/FREEZE_RULES_PLAN.md F1): transfers, line-up and captain lock only for players whose
// club kicks off within 2 h or has already played in the matchday. Everyone else stays available. Postponed matches freeze nobody.
import test from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { GAMER, bootDb, seedWorld } from "../helpers/db";

let db: PGlite; let w: Awaited<ReturnType<typeof seedWorld>>;
type Member = { id: string; position: string; club: string };
let members: Member[] = [];

test.before(async () => {
  db = await bootDb(); w = await seedWorld(db);
  members = await w.q<Member>("select p.id, p.position::text as position, p.club_id as club from squad_members sm join players p on p.id = sm.player_id where sm.squad_id = $1 order by length(p.last_name), p.last_name", [w.squadId]);
});
test.after(async () => { await db.close(); });

const lineup = (starters: string[], captain: string) => db.query("select update_squad_lineup($1,$2::uuid[],$3,$4)", [GAMER, starters, captain, w.day]);
const frozen = async (club: string) => (await w.q<{ f: boolean }>("select public.club_frozen($1,$2) f", [w.day, club]))[0].f;
const transferCheck = (sold: string, bought: string) => db.query("select assert_transfer_allowed($1,$2,$3,$4,'open')", [w.squadId, w.day, sold, bought]);

test("transfers, line-up and captain lock per club; other players stay available", async () => {
  const [c0, , c2, c3, c4, c5] = w.clubs;
  // 1-4-3-3 that puts a starter from clubs 0, 2, 3 and 4 on the pitch, with bench cover.
  const byPos = (pos: string) => members.filter((m) => m.position === pos);
  // Seed order P1..P19 cycles through clubs 0..4, so GK #3 is club 2 and the first DF/MF/FW cover clubs 0, 1, 3, 4.
  const starters = [byPos("GK")[2], ...byPos("DF").slice(0, 4), ...byPos("MF").slice(0, 3), ...byPos("FW").slice(0, 3)];
  const starterIds = starters.map((m) => m.id);
  const starterOf = (club: string) => starters.find((m) => m.club === club);
  const s0 = starterOf(c0), s2 = starterOf(c2), s3 = starterOf(c3), s4 = starterOf(c4);
  assert.ok(s0 && s2 && s3 && s4, "the seeded line-up covers clubs 0, 2, 3 and 4");

  await lineup(starterIds, s2.id);
  // PSG–PFC style: clubs 0/1 kick off in 1 h (frozen), clubs 2/3 in 5 h, clubs 4/5 in 8 h.
  await db.query("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at) values($1,$2,$3,now()+interval '1 hour'),($1,$4,$5,now()+interval '5 hours'),($1,$6,$7,now()+interval '8 hours')",
    [w.day, c0, w.clubs[1], c2, c3, c4, c5]);
  assert.deepEqual(await Promise.all(w.clubs.map(frozen)), [true, true, false, false, false, false]);

  // Captain: switch between players whose match is later is fine; a frozen player cannot become captain.
  await lineup(starterIds, s4.id);
  await assert.rejects(lineup(starterIds, s0.id), /TEAM_FROZEN/, "a player whose match starts within 2 h cannot become captain");

  // Line-up: a frozen starter cannot go to the bench; a starter of a later match can.
  const benchFor = (pos: string, notClubs: string[]) => members.find((m) => m.position === pos && !starterIds.includes(m.id) && !notClubs.includes(m.club));
  const s0Swap = benchFor(s0.position, []);
  if (s0Swap) await assert.rejects(lineup(starterIds.map((id) => (id === s0.id ? s0Swap.id : id)), s4.id), /TEAM_FROZEN/, "a frozen starter stays on the pitch");
  const movable = starters.find((m) => m.id !== s4.id && ![c0, w.clubs[1]].includes(m.club) && benchFor(m.position, [c0, w.clubs[1]]));
  assert.ok(movable, "a starter from a later match with an unfrozen bench player at his position");
  const sub = benchFor(movable.position, [c0, w.clubs[1]])!;
  const swapped = starterIds.map((id) => (id === movable.id ? sub.id : id));
  await lineup(swapped, s4.id);
  await lineup(starterIds, s4.id);

  // Transfers: selling a frozen player is refused; selling and buying players of later matches is allowed.
  const spare = (pos: string) => w.spare.find((p) => p.position === pos)!;
  await assert.rejects(transferCheck(s0.id, spare(s0.position).id), /TEAM_FROZEN/, "sold player frozen");
  await transferCheck(s2.id, spare(s2.position).id);

  // Clubs 4/5 have played: the captain (club 4) stays captain, and nobody from clubs 4/5 can be bought or sold.
  await db.query("update matches set kickoff_at=now()-interval '3 hours' where matchday_id=$1 and home_club_id=$2", [w.day, c4]);
  await assert.rejects(lineup(starterIds, s2.id), /TEAM_FROZEN/, "a captain whose match was played cannot be replaced");
  await lineup(starterIds, s4.id);
  await assert.rejects(transferCheck(s2.id, spare(s2.position).id), /TEAM_FROZEN/, "bought player (club 5) already played");
  await assert.rejects(transferCheck(s4.id, spare(s4.position).id), /TEAM_FROZEN/, "sold player already played");
});

test("a postponed match freezes neither of its clubs", async () => {
  const [c0, c1] = w.clubs;
  assert.equal(await frozen(c0), true);
  await db.query("update matches set is_postponed=true where matchday_id=$1 and home_club_id=$2", [w.day, c0]);
  assert.equal(await frozen(c0), false);
  assert.equal(await frozen(c1), false);
});

test("the freeze offset follows Barèmes freeze.hoursBeforeKickoff", async () => {
  const c2 = w.clubs[2];
  assert.equal(await frozen(c2), false, "5 h before kickoff with the default 2 h offset");
  await db.query("update rules_settings set settings = jsonb_set(coalesce(settings,'{}'::jsonb), '{freeze}', '{\"hoursBeforeKickoff\": 6}') where is_active");
  const [{ n }] = await w.q<{ n: string }>("select count(*) n from rules_settings where is_active");
  if (Number(n) === 0) await db.query("insert into rules_settings(version,settings,is_active) values(99,'{\"freeze\":{\"hoursBeforeKickoff\":6}}'::jsonb,true)");
  assert.equal(await frozen(c2), true, "6 h offset");
});
