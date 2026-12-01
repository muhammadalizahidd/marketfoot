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
    const { sold, bought } = gk(w);
    await db.query("select public.admin_transition_matchday($1,$2,'mercado')", [ADMIN, w.day]);
    const submit = (tax: number, commission: number) => db.query<{ id: string }>("select submit_mercado_order($1,$2,$3,$4,1000000,1000000,$5,$6) id", [GAMER, w.day, sold, bought, tax, commission]);
    await assert.rejects(() => submit(0, 100000), /STALE_ORDER/, "zero tax");
    await assert.rejects(() => submit(100000, 100000), /STALE_ORDER/, "free-transfer rate in the Mercato window");
    await assert.rejects(() => submit(80000, 0), /STALE_ORDER/, "commission dropped");
    await assert.rejects(() => submit(80000, 99999), /STALE_ORDER/, "commission reduced");
    assert.equal((await w.q("select 1 from mercado_orders")).length, 0);
    await activate(db, { transfers: { fixedMercadoCommission: 40000 } }, 70);
    await assert.rejects(() => submit(80000, 100000), /STALE_ORDER/, "the commission follows the Barèmes");
    const [order] = (await submit(80000, 40000)).rows;
    assert.ok(order.id);
  } finally { await db.close(); }
});

test("A7: the Mercato closing price respects market.valueFloor", async () => {
  const db = await bootDb();
  try {
    const w = await seedWorld(db);
    const { sold, bought } = gk(w);
    await db.query("select public.admin_transition_matchday($1,$2,'mercado')", [ADMIN, w.day]);
    const [order] = (await db.query<{ id: string }>("select submit_mercado_order($1,$2,$3,$4,1000000,1000000,80000,100000) id", [GAMER, w.day, sold, bought])).rows;
    await db.query("update matchdays set mercato_stage='frozen' where id=$1", [w.day]);
    await activate(db, { market: { valueFloor: 995000 } }, 80);
    const before = await budget(w);
    await db.query("select public.commit_mercado_run($1,$2,$3::jsonb,$4::jsonb)", [ADMIN, w.day, JSON.stringify([{ orderId: order.id }]),
      JSON.stringify([{ playerId: bought, beforeValue: 1000000, delta: 10000 }, { playerId: sold, beforeValue: 1000000, delta: -10000 }])]);
    assert.equal(await value(w, sold), 995000, "990 000 is lifted to the 995 000 floor");
    assert.equal(await value(w, bought), 1010000);
    // Tax keeps the submitted 8 % rate on the closing price: 80 800; commission 100 000.
    assert.equal(await budget(w), before + 995000 - 1010000 - 80800 - 100000);
  } finally { await db.close(); }
});
