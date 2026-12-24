import test from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { ADMIN, GAMER, bootDb, seedWorld } from "../helpers/db";

// A4: the database recomputes the transfer tax and the Mercato commission. A7: Barèmes values replace SQL literals.

type World = Awaited<ReturnType<typeof seedWorld>>;
const num = async (w: World, sql: string, params: unknown[] = []) => Number(Object.values((await w.q<Record<string, string>>(sql, params))[0])[0]);
const value = (w: World, id: string) => num(w, "select marketfoot_value from players where id=$1", [id]);
const realValue = (w: World, id: string) => num(w, "select real_value from players where id=$1", [id]);
const budget = (w: World) => num(w, "select budget from gamer_finances where gamer_id=$1", [GAMER]);
const gk = (w: World) => ({ sold: w.squad.find((p) => p.position === "GK")!.id, bought: w.spare.find((p) => p.position === "GK")!.id });
const activate = (db: PGlite, settings: unknown, version: number) =>
  db.query("update rules_settings set is_active=false").then(() => db.query("insert into rules_settings(version,settings,is_active) values($1,$2::jsonb,true)", [version, JSON.stringify(settings)]));

test("rule_num and transfer_tax: code defaults, then the active Barèmes", async () => {
  const db = await bootDb();
  try {
    const w = await seedWorld(db);

    await db.query("update squad_members set is_initial=false"); // these sales must move the market
    assert.equal(await num(w, "select public.rule_num('market.valueFloor')"), 500000);
    assert.equal(await num(w, "select public.rule_num('market.directDemandReal')"), 10000);
    assert.equal(await num(w, "select public.rule_num('budget.initial')"), 100000000);
    assert.equal(await num(w, "select public.initial_budget_value()"), 100000000, "flat starting budget (client, 29 Nov)");
    await assert.rejects(() => db.query("select public.rule_num('nope.missing')"), /UNKNOWN_RULE/);
    const tax = (value: number, window: boolean, day: number) => num(w, "select public.transfer_tax($1,$2,$3)", [value, window, day]);
    assert.deepEqual(await Promise.all([1, 17, 18, 26, 27, 34, 38].map((d) => tax(1000000, false, d))), [100000, 100000, 90000, 90000, 80000, 80000, 80000]);
    assert.deepEqual(await Promise.all([1, 17, 18, 26, 27, 34, 38].map((d) => tax(1000000, true, d))), [80000, 80000, 70000, 70000, 60000, 60000, 60000]);
    assert.equal(await num(w, "select public.transfer_tax(1000000,true)"), 80000, "two-argument form uses matchday 1");
    await activate(db, { market: { valueFloor: 750000 }, budget: { initial: 90000000 }, transfers: { tax: { direct: [{ throughMatchday: 17, rate: 0.05 }, { throughMatchday: 26, rate: 0.09 }, { throughMatchday: 34, rate: 0.08 }] } } }, 50);
    assert.equal(await num(w, "select public.rule_num('market.valueFloor')"), 750000);
    assert.equal(await num(w, "select public.rule_num('market.directDemandReal')"), 10000, "absent key falls back to the default");
    assert.equal(await num(w, "select public.initial_budget_value()"), 90000000);
    assert.equal(await tax(1000000, false, 3), 50000);
    assert.equal(await tax(1000000, true, 3), 80000);
  } finally { await db.close(); }
});

test("A4: a free transfer with a tampered tax is refused; the Barèmes tax and demand amounts apply", async () => {
  const db = await bootDb();
  try {
    const w = await seedWorld(db);

    await db.query("update squad_members set is_initial=false"); // these sales must move the market
    const { sold, bought } = gk(w);
    const start = await budget(w);
    const call = (tax: number) => db.query("select complete_direct_transfer($1,$2,$3,$4,1000000,1000000,$5,$6)", [GAMER, w.day, sold, bought, tax, start - tax]);
    await assert.rejects(() => call(0), /STALE_TRANSFER/, "zero tax");
    await assert.rejects(() => call(50000), /STALE_TRANSFER/, "under-declared tax");
    await assert.rejects(() => call(100000.01), /STALE_TRANSFER/, "off by a cent");
    assert.equal(await budget(w), start, "nothing moved");

    // Barèmes: free-transfer tax 5 % on matchday 1, value floor 990 000, impacts 30 000 / 20 000, real-value impact 5 000.
    await activate(db, { market: { valueFloor: 990000, directDemandReal: 5000 }, transfers: { impactBuy: 30000, impactSale: 20000, tax: { direct: [{ throughMatchday: 17, rate: 0.05 }, { throughMatchday: 26, rate: 0.09 }, { throughMatchday: 34, rate: 0.08 }] } } }, 60);
    await assert.rejects(() => call(100000), /STALE_TRANSFER/, "the old rate is stale once the Barèmes change");
    await call(50000);
    assert.equal(await budget(w), start - 50000);
    assert.equal(await value(w, bought), 1030000, "purchase impact from transfers.impactBuy");
    assert.equal(await realValue(w, bought), 1005000, "real-value impact from market.directDemandReal");
    assert.equal(await value(w, sold), 990000, "the sale cannot push the value below market.valueFloor");
    assert.equal(await realValue(w, sold), 995000);
    const [t] = await w.q<{ tax: string }>("select tax from direct_transfers");
    assert.equal(Number(t.tax), 50000, "the server-computed tax is stored");
  } finally { await db.close(); }
});

test("A4: a Mercato order with a tampered tax or commission is refused", async () => {
  const db = await bootDb();
  try {
    const w = await seedWorld(db);

    await db.query("update squad_members set is_initial=false"); // these sales must move the market
    const { sold, bought } = gk(w);
    await db.query("update matchdays set status='mercado' where id=$1", [w.day]);
    const submit = (tax: number, commission: number) => db.query<{ id: string }>("select submit_mercado_order($1,$2,$3,$4,1000000,1000000,$5,$6) id", [GAMER, w.day, sold, bought, tax, commission]);
    await assert.rejects(() => submit(0, 0), /STALE_ORDER/, "zero tax");
    await assert.rejects(() => submit(100000, 0), /STALE_ORDER/, "free-transfer rate in the Mercato window");
    await assert.rejects(() => submit(80000, 100000), /STALE_ORDER/, "no commission since the client's examples of 16 Dec");
    await assert.rejects(() => submit(80000, -1), /STALE_ORDER/, "negative commission");
    assert.equal((await w.q("select 1 from mercado_orders")).length, 0);
    await activate(db, { transfers: { fixedMercadoCommission: 40000 } }, 70);
    await assert.rejects(() => submit(80000, 0), /STALE_ORDER/, "the commission follows the Barèmes");
    const [order] = (await submit(80000, 40000)).rows;
    assert.ok(order.id);
  } finally { await db.close(); }
});

test("A7: the Mercato value respects market.valueFloor, and the price is half of the change really applied", async () => {
  const db = await bootDb();
  try {
    const w = await seedWorld(db);

    await db.query("update squad_members set is_initial=false"); // these sales must move the market
    const { sold, bought } = gk(w);
    await db.query("update matchdays set status='mercado' where id=$1", [w.day]);
    const [order] = (await db.query<{ id: string }>("select submit_mercado_order($1,$2,$3,$4,1000000,1000000,80000,0) id", [GAMER, w.day, sold, bought])).rows;
    await db.query("update matchdays set mercato_stage='frozen' where id=$1", [w.day]);
    await activate(db, { market: { valueFloor: 995000 } }, 80);
    const before = await budget(w);
    await db.query("select public.commit_mercado_run($1,$2,$3::jsonb,$4::jsonb)", [ADMIN, w.day, JSON.stringify([{ orderId: order.id }]),
      JSON.stringify([{ playerId: bought, beforeValue: 1000000, delta: 20000 }, { playerId: sold, beforeValue: 1000000, delta: -20000 }])]);
    assert.equal(await value(w, sold), 995000, "980 000 is lifted to the 995 000 floor");
    assert.equal(await value(w, bought), 1020000);
    // Sold at 997 500 (half of the 5 000 really lost), bought at 1 010 000, tax 8 % of the price: 80 800.
    assert.equal(await budget(w), before + 997500 - 1010000 - 80800);
  } finally { await db.close(); }
});

test("review: an admin cancel reverses the value effects recorded at transfer time, not the current Barèmes", async () => {
  const db = await bootDb();
  try {
    const w = await seedWorld(db);

    await db.query("update squad_members set is_initial=false"); // these sales must move the market
    const { sold, bought } = gk(w);
    const start = await budget(w);
    await db.query("select complete_direct_transfer($1,$2,$3,$4,1000000,1000000,100000,$5)", [GAMER, w.day, sold, bought, start - 100000]);
    const [t] = await w.q<{ id: string; applied_effects: Record<string, number> }>("select id,applied_effects from direct_transfers");
    assert.deepEqual(Object.fromEntries(Object.entries(t.applied_effects).map(([k, v]) => [k, Number(v)])), { boughtValue: 20000, boughtReal: 10000, soldValue: 20000, soldReal: 10000 });
    // The admin changes the impacts before cancelling.
    await activate(db, { market: { directDemandReal: 30000 }, transfers: { impactBuy: 50000, impactSale: 50000 } }, 90);
    await db.query("select public.admin_cancel_direct_transfer($1,$2)", [ADMIN, t.id]);
    assert.equal(await value(w, bought), 1000000);
    assert.equal(await realValue(w, bought), 1000000);
    assert.equal(await value(w, sold), 1000000);
    assert.equal(await realValue(w, sold), 1000000);
    assert.equal(await budget(w), start);
  } finally { await db.close(); }
});

test("review: a sale capped by the floor is reversed by the amount actually applied; legacy rows use the old literals", async () => {
  const db = await bootDb();
  try {
    const w = await seedWorld(db);

    await db.query("update squad_members set is_initial=false"); // these sales must move the market
    const { sold, bought } = gk(w);
    await activate(db, { market: { valueFloor: 990000 } }, 91);
    const start = await budget(w);
    await db.query("select complete_direct_transfer($1,$2,$3,$4,1000000,1000000,100000,$5)", [GAMER, w.day, sold, bought, start - 100000]);
    assert.equal(await value(w, sold), 990000, "capped at the floor: only 10 000 applied");
    const [t] = await w.q<{ id: string }>("select id from direct_transfers");
    await db.query("select public.admin_cancel_direct_transfer($1,$2)", [ADMIN, t.id]);
    assert.equal(await value(w, sold), 1000000, "the reversal adds back 10 000, not the full 20 000 impact");

    // A row written before A7 has no applied_effects: reversed with the 20 000 / 10 000 literals.
    await activate(db, {}, 92);
    const now = await budget(w);
    await db.query("select complete_direct_transfer($1,$2,$3,$4,1000000,1000000,100000,$5)", [GAMER, w.day, sold, bought, now - 100000]);
    await db.query("update direct_transfers set applied_effects=null where status='completed'");
    await activate(db, { transfers: { impactBuy: 70000, impactSale: 70000 } }, 93);
    const [legacy] = await w.q<{ id: string }>("select id from direct_transfers where status='completed'");
    await db.query("select public.admin_cancel_direct_transfer($1,$2)", [ADMIN, legacy.id]);
    assert.equal(await value(w, bought), 1000000);
    assert.equal(await value(w, sold), 1000000);
  } finally { await db.close(); }
});

test("review: the database still refuses a MarketFoot value below market.valueFloor", async () => {
  const db = await bootDb();
  try {
    const w = await seedWorld(db);

    await db.query("update squad_members set is_initial=false"); // these sales must move the market
    const { bought } = gk(w);
    const [club] = await w.q<{ id: string }>("select club_id id from players where id=$1", [bought]);
    const insert = (v: number) => db.query("insert into players(club_id,first_name,last_name,position,vm_value,marketfoot_value,real_value) values($1,'F','Floor','GK',$2,$2,$2)", [club.id, v]);
    await assert.rejects(() => insert(499999), /VALUE_BELOW_FLOOR/);
    await assert.rejects(() => db.query("update players set marketfoot_value=400000 where id=$1", [bought]), /VALUE_BELOW_FLOOR/);
    await activate(db, { market: { valueFloor: 300000 } }, 94);
    await insert(350000);
    await db.query("update players set marketfoot_value=400000 where id=$1", [bought]);
    await activate(db, { market: { valueFloor: 600000 } }, 95);
    await db.query("update players set marketfoot_value=450000 where id=$1", [bought]);
    assert.equal(await value(w, bought), 450000, "a value below a raised floor may still rise");
    await assert.rejects(() => db.query("update players set marketfoot_value=420000 where id=$1", [bought]), /VALUE_BELOW_FLOOR/);
  } finally { await db.close(); }
});
