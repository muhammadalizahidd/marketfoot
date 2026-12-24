// The client's "Rules in examples" (16 Dec 2026): Léo's week and scenarios 5 to 10 with their real volumes, on the database functions.
import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN, GAMER, bootDb, executeMercato, seedWorld } from "../helpers/db";

const M = 1_000_000;

test("Rules in examples: Léo's week, prices, order book and initial squads", async () => {
  const db = await bootDb();
  try {
    const w = await seedWorld(db);
    const fw = w.squad.filter((p) => p.position === "FW").map((p) => p.id), spare = w.spare.filter((p) => p.position === "FW").map((p) => p.id);
    const [everton, sink] = (await w.q<{ id: string }>("select id from players where first_name='R' order by last_name")).map((p) => p.id);
    const [lepaul, thauvin, danois] = fw, [gouiri, coulibaly, bourabaa] = spare;
    const num = async (sql: string, params: unknown[] = []) => Number(Object.values((await w.q(sql, params))[0])[0]);
    const value = (id: string) => num("select marketfoot_value from players where id=$1", [id]);
    const setValue = (id: string, v: number) => db.query("update players set marketfoot_value=$2 where id=$1", [id, v]);
    const budget = () => num("select budget from gamer_finances where gamer_id=$1", [GAMER]);
    const setBudget = (v: number) => db.query("update gamer_finances set budget=$2 where gamer_id=$1", [GAMER, v]);
    const squadValue = () => num("select sum(p.marketfoot_value) from squad_members sm join players p on p.id=sm.player_id where sm.squad_id=$1", [w.squadId]);
    const week = async () => [await squadValue(), await budget(), await num("select total_wealth from current_wealth() where gamer_id=$1", [GAMER])].map((v) => v / M);
    /** Runs a what-if and puts everything back. */
    const scenario = async (run: () => Promise<void>) => { await db.query("begin"); await run(); await db.query("rollback"); };

    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [GAMER]);
    assert.equal(await num("select count(*) from squad_members where squad_id=$1 and is_initial", [w.squadId]), 19, "the 19 players of a new team are its initial squad");

    // ── Part 2, scenario 1: 96 M€ + 4 M€, then +1.6 M€ of value and +2 M€ of budget ──
    const starters = [...["GK", "DF", "MF"].flatMap((position, i) => w.squad.filter((p) => p.position === position).slice(0, [1, 4, 3][i]).map((p) => p.id)), lepaul, thauvin, danois];
    const prime = (id: string) => (id === thauvin ? 300_000 : starters.includes(id) ? 90_000 : 50_000);
    const target = new Map([[lepaul, 5 * M], [thauvin, 10 * M], [danois, 5 * M]]);
    const others = w.squad.map((p) => p.id).filter((id) => !target.has(id));
    others.forEach((id, i) => target.set(id, i < others.length - 1 ? 4.8 * M : 77.6 * M - 4.8 * M * (others.length - 1)));
    for (const [id, after] of target) await setValue(id, after - prime(id));
    for (const [id, v] of [[gouiri, 10], [coulibaly, 5], [bourabaa, 9], [everton, 10], [sink, 10]] as const) await setValue(id, v * M);
    await setBudget(4 * M);
    assert.deepEqual(await week(), [96, 4, 100]);

    await db.query("select update_squad_lineup($1,$2::uuid[],$3,$4)", [GAMER, starters, thauvin, w.day]);
    const fixture = (await w.q<{ id: string }>("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at) values($1,$2,$3,now()+interval '1 day') returning id", [w.day, w.clubs[0], w.clubs[1]]))[0].id;
    await db.query("update matches set kickoff_at=now()-interval '1 minute' where id=$1", [fixture]);
    await db.query("select admin_transition_matchday($1,$2,'closed')", [ADMIN, w.day]);
    await db.query("update matches set home_score=1,away_score=0 where id=$1", [fixture]);
    const snaps = await w.q<{ id: string; player_id: string; is_starter: boolean }>("select id,player_id,is_starter from matchday_squad_snapshots where gamer_id=$1 and matchday_id=$2", [GAMER, w.day]);
    const effects = snaps.map((s) => {
      const base = prime(s.player_id), captain = s.player_id === thauvin, bonus = captain ? 150_000 : 0;
      const earned = base * (captain ? 2 : 1) + bonus;
      return { snapshotId: s.id, gamerId: GAMER, playerId: s.player_id, normalEffect: base, captainAdjustment: captain ? base : 0, bonusAdjustment: bonus, gamerEffect: earned, budgetDelta: s.is_starter ? earned : 0, lockedAccountDelta: 0, calculation: { isStarter: s.is_starter, bench: !s.is_starter } };
    });
    const predictions = [{ gamerId: GAMER, eligible: 1, correct: 1, resultPct: 100, averagePct: 100, x: 1, rawG: 350_000, earnings: 350_000, budgetDelta: 350_000, lockedAccountDelta: 0 }];
    const settlement = (await w.q<{ id: string }>("insert into matchday_settlements(matchday_id,rules_version,requested_by) values($1,'v3.2.0',$2) returning id", [w.day, ADMIN]))[0].id;
    await db.query("select commit_matchday_settlement($1,$2,$3::jsonb)", [ADMIN, settlement, JSON.stringify({ effects, playerValues: snaps.map((s) => ({ playerId: s.player_id, normalEffect: prime(s.player_id) })), predictions })]);
    assert.deepEqual(await week(), [97.6, 6, 103.6]);

    // ── The Mercato before the next matchday, with a crowd of managers ──
    const day = (await w.q<{ id: string }>("insert into matchdays(season_id,number,status) values($1,2,'draft') returning id", [w.season]))[0].id;
    await db.query("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at) values($1,$2,$3,now()+interval '4 days')", [day, w.clubs[0], w.clubs[1]]);
    await db.query("select admin_transition_matchday($1,$2,'mercado')", [ADMIN, day]);
    const place = async (sold: string, bought: string) => {
      const s = await value(sold), b = await value(bought);
      return (await w.q<{ id: string }>("select submit_mercado_order($1,$2,$3,$4,$5,$6,$7,0) id", [GAMER, day, sold, bought, s, b, b * 0.08]))[0].id;
    };
    const cancel = (id: string) => db.query("select cancel_mercado_order($1)", [id]);
    /** Inside a scenario: the call must fail, and the transaction goes on. */
    const refused = async (run: () => Promise<unknown>, code: RegExp) => { await db.query("savepoint refused"); await assert.rejects(run, code); await db.query("rollback to savepoint refused"); };
    let crowds = 0;
    /** `count` managers who each place one order; their sale is from an initial squad when `initial`. */
    const crowd = async (count: number, sold: string, bought: string, initial: boolean) => {
      const tag = `c${++crowds}x`;
      await db.query("insert into auth.users(id,email,raw_user_meta_data) select gen_random_uuid(), $1||n||'@test.dev', jsonb_build_object('username',$1||n) from generate_series(1,$2::int) n", [tag, count]);
      await db.query("insert into squads(gamer_id,name) select id, split_part(email,'@',1) from auth.users where email like $1||'%'", [tag]);
      await db.query("insert into squad_members(squad_id,player_id,acquired_value,is_initial) select id,$2,1000000,$3 from squads where name like $1||'%'", [tag, sold, initial]);
      await db.query("insert into mercado_orders(squad_id,matchday_id,sold_player_id,bought_player_id,submitted_sold_value,submitted_bought_value,submitted_tax,fixed_commission) select s.id,$2,$3,$4,a.marketfoot_value,b.marketfoot_value,b.marketfoot_value*0.08,0 from squads s, players a, players b where s.name like $1||'%' and a.id=$3 and b.id=$4", [tag, day, sold, bought]);
    };
    // The crowd's other side is never a player under test: buyers sell `others[0]` from initial squads (no effect), sellers buy `sink`.
    const buys = (count: number, player: string) => crowd(count, others[0], player, true);
    const sells = (count: number, player: string, initial = false) => crowd(count, player, sink, initial);
    const execution = async (id: string) => {
      const [e] = await w.q<{ sold_price: string; bought_price: string; tax: string }>("select sold_price,bought_price,tax from mercado_order_executions where order_id=$1", [id]);
      return [e.sold_price, e.bought_price, e.tax].map((v) => Number(v) / M);
    };

    // Scenarios 6 and 7: a loss, and sales from initial squads that do not count.
    for (const [purchases, counted, initial, after, price] of [[50, 300, 0, 5, 7.5], [0, 150, 100, 7, 8.5], [0, 0, 250, 10, 10]] as const) await scenario(async () => {
      await setValue(bourabaa, 10 * M);
      if (purchases) await buys(purchases, bourabaa);
      if (counted) await sells(counted, bourabaa);
      if (initial) await sells(initial, bourabaa, true);
      await executeMercato(db, day);
      assert.equal(await value(bourabaa), after * M);
      assert.equal(await num("select e.sold_price from mercado_order_executions e join mercado_orders o on o.id=e.order_id where o.sold_player_id=$1 limit 1", [bourabaa]), price * M);
    });

    // Scenarios 9 and 10: Lepaul falls or rises while Gouiri makes his big gain. Léo's own sale is one of the counted ones.
    for (const [purchases, sales, lepaulAfter, prices, left] of [[20, 119, 3, [4, 12.5, 1], -3.5], [120, 19, 7, [6, 12.5, 1], -1.5]] as const) await scenario(async () => {
      await db.query("update squad_members set is_initial=false where squad_id=$1 and player_id=$2", [w.squadId, lepaul]);
      const order = await place(lepaul, gouiri);
      await buys(299, gouiri); await sells(50, gouiri); await buys(purchases, lepaul); await sells(sales, lepaul);
      await executeMercato(db, day);
      assert.equal(await value(lepaul), lepaulAfter * M);
      assert.deepEqual(await execution(order), prices);
      assert.equal(await budget(), left * M);
    });

    // Part 3: the order book as a whole, and orders that cannot be deleted.
    await scenario(async () => {
      await setBudget(2 * M);
      await refused(() => place(lepaul, gouiri), /MERCADO_BUDGET/);
      const funding = await place(thauvin, coulibaly), funded = await place(lepaul, gouiri);
      await refused(() => cancel(funding), /ORDER_FUNDS_OTHERS/);
      await cancel(funded); await cancel(funding);
      assert.equal(await num("select count(*) from mercado_orders where status='pending'"), 0);
    });
    await scenario(async () => {
      // 3 players of one club: he sells 1, buys 2 and ends with 4. Without the sale he would have 5.
      await db.query("update players set club_id=$1 where id=any($2::uuid[])", [w.clubs[4], w.squad.map((p) => p.id)]);
      await db.query("update players set club_id=$1 where id=any($2::uuid[])", [w.clubs[5], [lepaul, others[0], others[1]]]);
      await db.query("update players set club_id=$1 where id=$2", [w.clubs[2], coulibaly]);
      await setBudget(60 * M);
      const sale = await place(lepaul, coulibaly);
      await place(thauvin, gouiri); await place(danois, bourabaa);
      await refused(() => cancel(sale), /ORDER_KEEPS_CLUB_LIMIT/);
      await refused(() => place(fw[3], everton), /CLUB_LIMIT/);
    });
    // Part 5 in a Mercato: a negative budget must go up.
    await scenario(async () => {
      await setBudget(-2.5 * M);
      await refused(() => place(thauvin, everton), /MERCADO_BUDGET/);
      await place(thauvin, coulibaly);
    });

    // ── Scenarios 5 and 8, then parts 5 and 6: the same week goes on ──
    const order = await place(lepaul, gouiri);
    await buys(299, gouiri); await sells(50, gouiri);
    await executeMercato(db, day);
    assert.equal(await value(gouiri), 15 * M);
    assert.deepEqual(await execution(order), [5, 12.5, 1]);
    assert.equal(await num("select acquired_value from squad_members where squad_id=$1 and player_id=$2", [w.squadId, gouiri]), 12.5 * M);
    assert.deepEqual(await week(), [107.6, -2.5, 105.1]);

    await db.query("select admin_transition_matchday($1,$2,'open')", [ADMIN, day]);
    const direct = async (sold: string, bought: string) => {
      const s = await value(sold), b = await value(bought), now = await budget();
      await db.query("select complete_direct_transfer($1,$2,$3,$4,$5,$6,$7,$8)", [GAMER, day, sold, bought, s, b, b / 10, now + s - b - b / 10]);
      return (await budget()) / M;
    };
    await assert.rejects(() => direct(thauvin, everton), /INSUFFICIENT_BUDGET/);
    await assert.rejects(() => direct(danois, everton), /INSUFFICIENT_BUDGET/);
    await scenario(async () => { assert.equal(await direct(thauvin, bourabaa), -2.4); });
    assert.equal(await direct(thauvin, coulibaly), 2);
    // The document leaves out the 20 k€ his purchase adds to Coulibaly; the site counts it.
    assert.deepEqual(await week(), [102.62, 2, 104.62]);
    assert.equal(await value(thauvin), 10 * M, "sold from the initial squad: no fall");
  } finally { await db.close(); }
});
