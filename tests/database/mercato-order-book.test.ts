// Order book (docs/MERCATO_ORDER_BOOK_PLAN.md): deleting an order frees a slot in the quota of 4, as PRD §9.1 says.
import test from "node:test";
import assert from "node:assert/strict";
import { GAMER, bootDb, seedWorld } from "../helpers/db";

test("4 orders fill the quota; deleting one lets the gamer place another", async () => {
  const db = await bootDb();
  try {
    const w = await seedWorld(db);
    // Test shortcut: matchday straight into its Mercato window (the lifecycle is covered in tests/admin/mercato-transfers).
    await db.query("update matchdays set status='mercado' where id=$1", [w.day]);
    const sold = (pos: string, i = 0) => w.squad.filter((p) => p.position === pos)[i].id;
    const bought = (pos: string, i = 0) => w.spare.filter((p) => p.position === pos)[i].id;
    const place = (s: string, b: string) => db.query<{ id: string }>("select submit_mercado_order($1,$2,$3,$4,1000000,1000000,80000,100000) id", [GAMER, w.day, s, b]);

    const ids: string[] = [];
    for (const pos of ["GK", "DF", "MF", "FW"]) ids.push((await place(sold(pos), bought(pos))).rows[0].id);
    await assert.rejects(place(sold("DF", 1), bought("DF", 1)), /TRANSFER_QUOTA/, "a 5th order is refused");

    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [GAMER]);
    await db.query("select cancel_mercado_order($1)", [ids[1]]);
    assert.equal((await w.q<{ status: string }>("select status from mercado_orders where id=$1", [ids[1]]))[0].status, "cancelled");
    await place(sold("DF", 1), bought("DF", 1));

    // Once the window is closed, nothing can be deleted any more.
    await db.query("update matchdays set mercato_stage='frozen' where id=$1", [w.day]);
    await assert.rejects(db.query("select cancel_mercado_order($1)", [ids[0]]), /ORDER_NOT_CANCELLABLE/);
  } finally { await db.close(); }
});
