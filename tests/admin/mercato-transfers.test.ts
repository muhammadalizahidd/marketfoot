import test from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { ADMIN, GAMER, bootDb, executeMercato, seedWorld } from "../helpers/db";

type World = Awaited<ReturnType<typeof seedWorld>>;
const fails = (db: PGlite, sql: string, params: unknown[], code: RegExp) => assert.rejects(() => db.query(sql, params as never), code);
const budgetOf = async (w: World) => Number((await w.q<{ b: string }>("select budget b from gamer_finances where gamer_id=$1", [GAMER]))[0].b);
const owns = async (w: World, id: string) => (await w.q("select 1 from squad_members where squad_id=$1 and player_id=$2", [w.squadId, id])).length === 1;
const valueOf = async (w: World, id: string) => Number((await w.q<{ v: string }>("select marketfoot_value v from players where id=$1", [id]))[0].v);
const pair = (w: World, position: string, i = 0) => ({ sold: w.squad.filter((p) => p.position === position)[i].id, bought: w.spare.filter((p) => p.position === position)[i].id });
const transition = (db: PGlite, day: string, to: string) => db.query("select public.admin_transition_matchday($1,$2,$3::public.matchday_status)", [ADMIN, day, to]);
const order = (db: PGlite, day: string, sold: string, bought: string) => db.query<{ id: string }>("select submit_mercado_order($1,$2,$3,$4,1000000,1000000,80000,0) id", [GAMER, day, sold, bought]);
const asGamer = (db: PGlite) => db.query("select set_config('request.jwt.claim.sub',$1,false)", [GAMER]);

/**
 * J1 was played (a fixture involving the GK's club kicked off), closed and settled; J2 is in its Mercato window.
 * Returns the world and J2's id.
 */
async function mercatoWorld() {
  const db = await bootDb(); const w = await seedWorld(db);
  await db.query("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at) values($1,$2,$3,now()-interval '1 day')", [w.day, w.clubs[0], w.clubs[1]]);
  await transition(db, w.day, "closed");
  await db.query("update matchdays set status='settled' where id=$1", [w.day]);
  const day2 = (await w.q<{ id: string }>("insert into matchdays(season_id,number,status) values($1,2,'draft') returning id", [w.season]))[0].id;
  await db.query("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at) values($1,$2,$3,now()+interval '4 days')", [day2, w.clubs[0], w.clubs[1]]);
  await transition(db, day2, "mercado");
  return { db, w, day2 };
}

test("a free transfer can be cancelled by an admin and restores squad, budget and values", async () => {
  const db = await bootDb(); const w = await seedWorld(db);
  await db.query("update squad_members set is_initial=false");
  const { sold, bought } = pair(w, "GK");
  const start = await budgetOf(w);
  const tax = 100000;
  await db.query("select complete_direct_transfer($1,$2,$3,$4,1000000,1000000,$5,$6)", [GAMER, w.day, sold, bought, tax, start - tax]);
  assert.equal(await owns(w, sold), false); assert.equal(await owns(w, bought), true);
  assert.equal(await budgetOf(w), start - tax);
  const [t] = await w.q<{ id: string; before_member: { is_initial: boolean }; sale_applied: boolean }>("select id,before_member,sale_applied from direct_transfers");
  assert.equal(t.before_member.is_initial, false, "the replaced member is recorded");
  assert.equal(t.sale_applied, true, "a sale of a non-initial member moves the market");
  assert.equal(await valueOf(w, sold), 980000, "the seller's value dropped");
  assert.equal(await valueOf(w, bought), 1020000, "the buyer's demand raised the value");

  await fails(db, "select public.admin_cancel_direct_transfer($1,$2)", [GAMER, t.id], /ADMIN_REQUIRED/);
  await db.query("select public.admin_cancel_direct_transfer($1,$2)", [ADMIN, t.id]);
  assert.equal(await owns(w, sold), true); assert.equal(await owns(w, bought), false);
  assert.equal(await budgetOf(w), start);
  assert.equal(await valueOf(w, bought), 1000000);
  assert.equal(await valueOf(w, sold), 1000000, "the sale effect is reversed too");
  const [ledger] = await w.q<{ n: string }>("select count(*) n from financial_ledger where idempotency_key=$1", [`direct-reversal:${t.id}`]);
  assert.equal(Number(ledger.n), 1);
  await fails(db, "select public.admin_cancel_direct_transfer($1,$2)", [ADMIN, t.id], /ALREADY_CANCELLED/);

  // Once the matchday is closed the free transfer is history.
  const start2 = await budgetOf(w);
  await db.query("select complete_direct_transfer($1,$2,$3,$4,1000000,1000000,100000,$5)", [GAMER, w.day, sold, bought, start2 - 100000]);
  const [t2] = await w.q<{ id: string }>("select id from direct_transfers where status='completed'");
  await transition(db, w.day, "closed");
  await fails(db, "select public.admin_cancel_direct_transfer($1,$2)", [ADMIN, t2.id], /MATCHDAY_CLOSED/);
});

test("lifecycle: J_N closes (snapshot) and settles before the Mercato of J_N+1 opens", async () => {
  const db = await bootDb(); const w = await seedWorld(db);
  const day2 = (await w.q<{ id: string }>("insert into matchdays(season_id,number,status) values($1,2,'draft') returning id", [w.season]))[0].id;
  const fixture = (await w.q<{ id: string }>("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at) values($1,$2,$3,now()+interval '1 hour') returning id", [w.day, w.clubs[0], w.clubs[1]]))[0].id;

  await fails(db, "select public.admin_transition_matchday($1,$2,'mercado')", [ADMIN, w.day], /INVALID_LIFECYCLE_TRANSITION/);
  await fails(db, "select public.admin_transition_matchday($1,$2,'mercado')", [ADMIN, day2], /ANOTHER_MATCHDAY_LIVE/);
  await fails(db, "select public.admin_transition_matchday($1,$2,'closed')", [ADMIN, w.day], /MATCHES_NOT_STARTED/);
  await db.query("update matches set kickoff_at=now()-interval '2 hours' where id=$1", [fixture]);
  await transition(db, w.day, "closed");
  const [snaps] = await w.q<{ n: string }>("select count(*) n from matchday_squad_snapshots where matchday_id=$1", [w.day]);
  assert.equal(Number(snaps.n), 19, "closing the played matchday freezes the squads");

  await fails(db, "select public.admin_transition_matchday($1,$2,'mercado')", [ADMIN, day2], /PREVIOUS_NOT_SETTLED/);
  await db.query("update matchdays set status='settled' where id=$1", [w.day]);
  await transition(db, day2, "mercado");
  const [stage] = await w.q<{ mercato_stage: string; open_h: string }>("select mercato_stage, extract(epoch from mercato_closes_at-mercato_opens_at)/3600 open_h from matchdays where id=$1", [day2]);
  assert.equal(stage.mercato_stage, "open");
  assert.equal(Number(stage.open_h), 24, "without a planned closing time the window lasts 24 h (PRD §9.1)");
  await fails(db, "select public.admin_transition_matchday($1,$2,'closed')", [ADMIN, day2], /INVALID_LIFECYCLE_TRANSITION/);
});

test("Mercato before J_N+1: orders work after J_N was played, line-up stays editable, quota of 4 is shared with the free transfers that follow", async () => {
  const { db, w, day2 } = await mercatoWorld();
  // The GK's club played J1: under the old lifecycle this order failed TEAM_FROZEN.
  const o1 = (await order(db, day2, pair(w, "GK").sold, pair(w, "GK").bought)).rows[0].id;
  const o2 = (await order(db, day2, pair(w, "DF").sold, pair(w, "DF").bought)).rows[0].id;
  const o3 = (await order(db, day2, pair(w, "MF").sold, pair(w, "MF").bought)).rows[0].id;

  // PRD §7.4: substitutions and captain choice stay possible during the Mercato.
  const pick = (position: string, count: number) => w.squad.filter((p) => p.position === position).slice(0, count).map((p) => p.id);
  const starters = [...pick("GK", 1), ...pick("DF", 4), ...pick("MF", 3), ...pick("FW", 3)];
  await db.query("select update_squad_lineup($1,$2::uuid[],$3,$4)", [GAMER, starters, starters[10], day2]);

  // Closing the window: no new order, no cancellation, the site itself is not frozen.
  await db.query("update matchdays set mercato_stage='frozen' where id=$1", [day2]);
  await fails(db, "select submit_mercado_order($1,$2,$3,$4,1000000,1000000,80000,0)", [GAMER, day2, pair(w, "FW").sold, pair(w, "FW").bought], /MERCADO_NOT_OPEN/);
  await asGamer(db);
  await fails(db, "select cancel_mercado_order($1)", [o3], /ORDER_NOT_CANCELLABLE/);
  const [site] = await w.q<{ frozen: boolean }>("select frozen from site_state");
  assert.equal(site.frozen, false);
  await db.query("select update_squad_lineup($1,$2::uuid[],$3,$4)", [GAMER, starters, starters[9], day2]);

  await fails(db, "select public.admin_transition_matchday($1,$2,'open')", [ADMIN, day2], /MERCADO_ORDERS_MUST_BE_EXECUTED/);
  assert.ok(o1 && o2);
  await executeMercato(db, day2);
  await transition(db, day2, "open");
  const [thawed] = await w.q<{ mercato_stage: string }>("select mercato_stage from matchdays where id=$1", [day2]);
  assert.equal(thawed.mercato_stage, "thawed");

  // J1's snapshot was taken before the Mercato: no player bought in it earns J1 primes.
  const bought = ["GK", "DF", "MF"].map((p) => pair(w, p).bought);
  const [leak] = await w.q<{ n: string }>("select count(*) n from matchday_squad_snapshots where matchday_id=$1 and player_id = any($2::uuid[])", [w.day, bought]);
  assert.equal(Number(leak.n), 0);

  // 3 orders + 1 free transfer = 4; the 5th is refused.
  const fw = pair(w, "FW");
  const before = await budgetOf(w);
  await db.query("select complete_direct_transfer($1,$2,$3,$4,1000000,1000000,100000,$5)", [GAMER, day2, fw.sold, fw.bought, before - 100000]);
  const fw2 = pair(w, "FW", 1);
  await fails(db, "select complete_direct_transfer($1,$2,$3,$4,1000000,1000000,100000,$5)", [GAMER, day2, fw2.sold, fw2.bought, before - 200000], /TRANSFER_QUOTA/);
});

test("the closing time is exact: no order or cancellation after mercato_closes_at, even before the admin or scheduler acts", async () => {
  const { db, w, day2 } = await mercatoWorld();
  const o = (await order(db, day2, pair(w, "GK").sold, pair(w, "GK").bought)).rows[0].id;
  await db.query("update matchdays set mercato_closes_at=now()-interval '1 second' where id=$1", [day2]);
  await fails(db, "select submit_mercado_order($1,$2,$3,$4,1000000,1000000,80000,0)", [GAMER, day2, pair(w, "DF").sold, pair(w, "DF").bought], /MERCADO_CLOSED/);
  await asGamer(db);
  await fails(db, "select cancel_mercado_order($1)", [o], /ORDER_NOT_CANCELLABLE/);
});

test("Mercato execution pays half of the change and can be rolled back exactly", async () => {
  const { db, w, day2 } = await mercatoWorld();
  await db.query("update squad_members set is_initial=false");
  const { sold, bought } = pair(w, "GK");
  const o = (await order(db, day2, sold, bought)).rows[0].id;
  await db.query("update matchdays set mercato_stage='frozen' where id=$1", [day2]);
  const before = await budgetOf(w);
  // A site still running the old rule (half of the change on the value) is refused instead of executing wrongly.
  await fails(db, "select public.commit_mercado_run($1,$2,$3::jsonb,$4::jsonb)", [ADMIN, day2, JSON.stringify([{ orderId: o }]), JSON.stringify([{ playerId: bought, beforeValue: 1000000, delta: 10000 }, { playerId: sold, beforeValue: 1000000, delta: -10000 }])], /STALE_REVIEW/);
  await executeMercato(db, day2);
  assert.equal(await owns(w, bought), true); assert.equal(await owns(w, sold), false);
  assert.equal(await valueOf(w, bought), 1020000); assert.equal(await valueOf(w, sold), 980000);
  // Prices: sold 990 000, bought 1 010 000, tax 8 % of the price (80 800).
  assert.equal(await budgetOf(w), before + 990000 - 1010000 - 80800);

  await fails(db, "select public.admin_rollback_mercado_run($1,$2)", [GAMER, day2], /ADMIN_REQUIRED/);
  const [count] = await w.q<{ n: number }>("select public.admin_rollback_mercado_run($1,$2) n", [ADMIN, day2]);
  assert.equal(count.n, 1);
  assert.equal(await owns(w, sold), true); assert.equal(await owns(w, bought), false);
  assert.equal(await budgetOf(w), before);
  assert.equal(await valueOf(w, bought), 1000000); assert.equal(await valueOf(w, sold), 1000000);
  const [status] = await w.q<{ status: string }>("select status from mercado_orders where id=$1", [o]);
  assert.equal(status.status, "pending", "the order is back in the book");
  await fails(db, "select public.admin_rollback_mercado_run($1,$2)", [ADMIN, day2], /NO_COMPLETED_RUN/);
  await executeMercato(db, day2);
  await transition(db, day2, "open");
});
