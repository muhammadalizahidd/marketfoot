// The 32 active players whose live value had cents on 25 Dec 2026: their tax is rounded to the nearest cent, the same on the site and in the database.
import test from "node:test";
import assert from "node:assert/strict";
import { calculateMercadoExecutionTax, calculateMercadoOrderCost, validateDirectTransfer } from "@/rules";
import { GAMER, bootDb, executeMercato, seedWorld } from "../helpers/db";

const values = [4521466.89, 4691001.6, 4691129.74, 4693727.53, 4693976.66, 4698525.84, 4699938.87, 4722289.71, 4748239.35, 4753661.34, 5322393.92, 5416375.3, 5432758.46, 5465789.44, 5469512.82, 5890147.65, 5934392.46, 5967824.99, 6081163.89, 6098876.4, 7227764.14, 7316407.22, 7548963.47, 7723730.93, 7773766.42, 8155501.4, 8754123.41, 10339389.61, 11006734.4, 11178257.82, 11641294.75, 16240856.45];
const directTax = (value: number, matchday: number) => { const r = validateDirectTransfer({ budget: 50_000_000, soldValue: 0, boughtValue: value, matchday, transfersAlreadyMade: 0 }); assert.ok(r.ok); return r.value; };

test("a player whose value has cents can be bought, directly and in the Mercato", async () => {
  const db = await bootDb();
  try {
    const w = await seedWorld(db);
    const num = async (sql: string, params: unknown[] = []) => Number(Object.values((await w.q(sql, params))[0])[0]);
    // 0.05 at 10 % is exactly half a cent: both sides round it up.
    for (const day of [2, 20, 30]) {
      const rows = await w.q<{ v: string; direct: string; mercato: string }>("select v, public.transfer_tax(v,false,$2) direct, public.transfer_tax(v,true,$2) mercato from unnest($1::numeric[]) v", [[...values, 1000000.05, 1000000.15], day]);
      for (const row of rows) {
        assert.equal(directTax(Number(row.v), day).tax, Number(row.direct), `direct ${row.v} J${day}`);
        assert.equal(calculateMercadoOrderCost({ soldValue: 0, boughtValue: Number(row.v), matchday: day }).tax, Number(row.mercato), `mercato ${row.v} J${day}`);
      }
    }
    assert.equal(directTax(16240856.45, 2).tax, 1624085.65);

    const fw = w.squad.filter((p) => p.position === "FW").map((p) => p.id), spare = w.spare.filter((p) => p.position === "FW").map((p) => p.id);
    const budget = () => num("select budget from gamer_finances where gamer_id=$1", [GAMER]);
    await db.query("update players set marketfoot_value=16240856.45 where id=any($1::uuid[])", [[spare[0], spare[1]]]);

    // Direct transfer, with the figures the site sends.
    const before = await budget(), bill = validateDirectTransfer({ budget: before, soldValue: 1_000_000, boughtValue: 16240856.45, matchday: 1, transfersAlreadyMade: 0 });
    assert.ok(bill.ok);
    await db.query("select complete_direct_transfer($1,$2,$3,$4,1000000,16240856.45,$5,$6)", [GAMER, w.day, fw[0], spare[0], bill.value.tax, bill.value.resultingBudget]);
    assert.equal(await budget(), bill.value.resultingBudget);

    // Mercato: one purchase, so the price is 10 000 € above the value and the tax follows the price.
    const day = (await w.q<{ id: string }>("insert into matchdays(season_id,number,status) values($1,2,'open') returning id", [w.season]))[0].id;
    await db.query("update matchdays set status='mercado' where id=$1", [day]);
    const cost = calculateMercadoOrderCost({ soldValue: 1_000_000, boughtValue: 16240856.45, matchday: 2 });
    assert.equal(cost.tax, 1299268.52);
    const order = (await w.q<{ id: string }>("select submit_mercado_order($1,$2,$3,$4,1000000,16240856.45,$5,0) id", [GAMER, day, fw[1], spare[1], cost.tax]))[0].id;
    await executeMercato(db, day);
    const [done] = await w.q<{ bought_price: string; tax: string }>("select bought_price,tax from mercado_order_executions where order_id=$1", [order]);
    assert.deepEqual([Number(done.bought_price), Number(done.tax)], [16250856.45, 1300068.52]);
    assert.equal(calculateMercadoExecutionTax({ submittedTax: cost.tax, submittedBoughtValue: 16240856.45 }, 16250856.45), Number(done.tax));
  } finally { await db.close(); }
});
