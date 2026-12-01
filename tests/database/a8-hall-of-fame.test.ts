// A8 · Hall of Fame aggregated in SQL (PRD §16A).
// Seeds well over 1 000 rows per source table (generate_series), then checks that public.hall_of_fame returns exactly
// what the former TypeScript aggregation (ported below, run on the complete raw rows) produced: same entries, order,
// tie-break, sequential ranks, top 10 and the viewer's own entry.
// Rows are inserted directly (no settlement payload): bench rows carry a gamer_effect tally but no money (A1).
import test from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { ADMIN, bootDb, seedWorld } from "../helpers/db";

let db: PGlite; let w: Awaited<ReturnType<typeof seedWorld>>; let season2: string;
type Scope = "day" | "season";
const CATEGORIES = ["managers.perfs", "managers.banc", "managers.mercato", "joueurs.perfs", "joueurs.achats", "joueurs.ventes"] as const;
type Category = typeof CATEGORIES[number];

test.before(async () => {
  db = await bootDb(); w = await seedWorld(db);
  // 60 gamers (the auth trigger creates their profiles and finances), every third one with an avatar.
  await db.exec(`insert into auth.users(id,email,raw_user_meta_data) select gen_random_uuid(),'hof'||g||'@test.dev',jsonb_build_object('username','Hof'||lpad(g::text,3,'0')) from generate_series(1,60) g;
    update profiles set avatar_url='https://img.test/'||username||'.png' where username like 'Hof%' and right(username,1) in ('0','3','6','9');`);
  // Raw seeding below bypasses the Mercato/freeze triggers (every row is still valid against the FKs).
  await db.exec(`set session_replication_role=replica;
    insert into squads(gamer_id,name) select id,'Squad '||username from profiles where username like 'Hof%';
    insert into seasons(name,starts_on,ends_on,is_current,status) values('2025/2026','2025-08-01','2026-06-01',false,'finished');
    insert into matchdays(season_id,number,status) select '${w.season}',n,'settled' from generate_series(2,8) n;
    insert into matchdays(season_id,number,status) select (select id from seasons where name='2025/2026'),n,'settled' from generate_series(1,6) n;
    -- 4 snapshots per (Hof squad, matchday): 3 starters (one captain) and 1 bench player.
    insert into matchday_squad_snapshots(matchday_id,squad_id,gamer_id,player_id,club_id,position,acquired_value,marketfoot_value,real_value,is_starter,is_captain,frozen_at)
    select d.id,sq.id,sq.gamer_id,p.id,p.club_id,p.position,500000+(abs(hashtext(sq.id::text||p.id::text||d.id::text))%40)*25000,1000000,1000000,k<3,k=0,now()-make_interval(days=>d.number)
    from squads sq join profiles pr on pr.id=sq.gamer_id and pr.username like 'Hof%' cross join matchdays d cross join generate_series(0,3) k
    cross join lateral (select id,club_id,position from players order by md5(id::text||sq.id::text) offset k limit 1) p;
    -- One completed settlement per matchday, plus a failed one on S1 J2 that must never count.
    insert into matchday_settlements(matchday_id,rules_version,status,requested_by) select id,'v-hof','completed','${ADMIN}' from matchdays;
    insert into matchday_settlements(matchday_id,rules_version,status,requested_by) select id,'v-failed','failed','${ADMIN}' from matchdays where season_id='${w.season}' and number=2;
    -- Effects: coarse amounts (many ties, some negative), ~5% reversed.
    insert into settlement_player_effects(settlement_id,snapshot_id,player_id,gamer_id,normal_effect,captain_adjustment,gamer_effect,calculation,reversed_at)
    select st.id,s.id,s.player_id,s.gamer_id,((abs(hashtext(s.id::text))%60)-15)*5000,0,((abs(hashtext(s.id::text||'g'))%40)-10)*10000,'{}'::jsonb,
           case when abs(hashtext(s.id::text||'r'))%20=0 then now() end
    from matchday_squad_snapshots s join matchday_settlements st on st.matchday_id=s.matchday_id;
    -- Player value history (decision 1 Dec: joueurs.perfs = each player's own match prime, once per matchday, owned or
    -- not): one real-value row per player per settlement, plus noise that must not count (reversals, market values).
    insert into player_value_history(player_id,matchday_id,settlement_id,value_kind,previous_value,next_value,reason)
    select p.id,st.matchday_id,st.id,'real_value',1000000,1000000+((abs(hashtext(p.id::text||st.id::text))%60)-15)*5000,'matchday_settlement'
    from players p cross join matchday_settlements st;
    insert into player_value_history(player_id,matchday_id,settlement_id,value_kind,previous_value,next_value,reason)
    select h.player_id,h.matchday_id,h.settlement_id,'real_value',h.next_value,h.previous_value,'settlement_reversal' from player_value_history h where abs(hashtext(h.player_id::text))%7=0;
    insert into player_value_history(player_id,matchday_id,settlement_id,value_kind,previous_value,next_value,reason)
    select h.player_id,h.matchday_id,h.settlement_id,'marketfoot_value',1000000,9000000,'matchday_settlement' from player_value_history h where h.reason='matchday_settlement' and abs(hashtext(h.player_id::text))%5=0;
    -- Mercato orders (executed / cancelled) and direct transfers (completed / cancelled) selling snapshot players.
    insert into mercado_orders(squad_id,matchday_id,sold_player_id,bought_player_id,submitted_sold_value,submitted_bought_value,submitted_tax,fixed_commission,status)
    select s.squad_id,s.matchday_id,s.player_id,(select id from players where id<>s.player_id order by md5(id::text||s.id::text) limit 1),
           500000+(abs(hashtext(s.id::text||'v'))%40)*20000,1000000,0,0,(case when abs(hashtext(s.id::text||'o'))%5=0 then 'cancelled' else 'executed' end)::mercado_order_status
    from matchday_squad_snapshots s where not s.is_starter or abs(hashtext(s.id::text||'m'))%3=0;
    insert into direct_transfers(squad_id,matchday_id,sold_player_id,bought_player_id,sold_value,bought_value,tax,status)
    select s.squad_id,s.matchday_id,s.player_id,(select id from players where id<>s.player_id order by md5(id::text||s.id::text||'d') limit 1),
           500000+(abs(hashtext(s.id::text||'w'))%40)*20000,1000000,0,(case when abs(hashtext(s.id::text||'c'))%4=0 then 'cancelled' else 'completed' end)::transfer_status
    from matchday_squad_snapshots s where abs(hashtext(s.id::text||'t'))%3=0;
    -- A sale with no snapshot behind it is skipped by the capital-gain category.
    insert into direct_transfers(squad_id,matchday_id,sold_player_id,bought_player_id,sold_value,bought_value,tax,status)
    select '${w.squadId}','${w.day}','${w.squad[0].id}','${w.spare[0].id}',9000000,1000000,0,'completed';
    set session_replication_role=origin;`);
  season2 = (await w.q<{ id: string }>("select id from seasons where name='2025/2026'"))[0].id;
});

// ── Reference: the pre-A8 TypeScript aggregation, run on complete raw rows (no API cap). ────────────────────────────
type Entry = { key: string; gamerId?: string; amount: number };
type Ref = { rank: number; key: string; gamerId?: string; amount: number; isMe: boolean };

const keyOf = (id: string, season: string, number: number | null) => `${id}:${season}:${number}`;
function add(totals: Map<string, Entry>, id: string, season: string, number: number | null, amount: number, gamerId?: string) {
  const key = keyOf(id, season, number);
  const entry = totals.get(key) ?? { key, gamerId, amount: 0 };
  entry.amount += amount;
  totals.set(key, entry);
}

async function referenceEntries(category: Category, scope: Scope, seasonName?: string): Promise<Entry[]> {
  const totals = new Map<string, Entry>();
  const num = (n: number) => (scope === "day" ? n : null);
  const keep = (season: string) => !seasonName || season === seasonName;
  if (category === "joueurs.perfs") {
    const rows = await w.q<{ player_id: string; delta: string; number: number; season: string }>(
      `select h.player_id,h.next_value-h.previous_value delta,d.number,se.name season from player_value_history h
       join matchday_settlements st on st.id=h.settlement_id join matchdays d on d.id=st.matchday_id join seasons se on se.id=d.season_id
       where st.status='completed' and h.value_kind='real_value' and h.reason='matchday_settlement'`);
    for (const row of rows) if (keep(row.season)) add(totals, row.player_id, row.season, num(row.number), Number(row.delta));
  } else if (category === "managers.perfs" || category === "managers.banc") {
    const rows = await w.q<{ gamer_id: string; player_id: string; gamer_effect: string; normal_effect: string; is_starter: boolean; number: number; season: string }>(
      `select e.gamer_id,e.player_id,e.gamer_effect,e.normal_effect,s.is_starter,d.number,se.name season from settlement_player_effects e
       join matchday_squad_snapshots s on s.id=e.snapshot_id join matchday_settlements st on st.id=e.settlement_id
       join matchdays d on d.id=st.matchday_id join seasons se on se.id=d.season_id where e.reversed_at is null and st.status='completed'`);
    for (const row of rows) {
      if (!keep(row.season)) continue;
      if (category === "joueurs.perfs") add(totals, row.player_id, row.season, num(row.number), Number(row.normal_effect));
      else if (row.is_starter === (category === "managers.perfs")) add(totals, row.gamer_id, row.season, num(row.number), Number(row.gamer_effect), row.gamer_id);
    }
  } else if (category === "joueurs.achats" || category === "joueurs.ventes") {
    const column = category === "joueurs.achats" ? "bought_player_id" : "sold_player_id";
    const rows = await w.q<{ player: string; number: number; season: string }>(`select o.${column} player,d.number,se.name season from mercado_orders o join matchdays d on d.id=o.matchday_id join seasons se on se.id=d.season_id where o.status='executed'`);
    for (const row of rows) if (keep(row.season)) add(totals, row.player, row.season, num(row.number), 1);
  } else {
    const snaps = await w.q<{ squad_id: string; player_id: string; acquired_value: string }>("select squad_id,player_id,acquired_value from matchday_squad_snapshots order by frozen_at desc,id");
    const acquired = new Map<string, number>();
    for (const snap of snaps) { const key = `${snap.squad_id}:${snap.player_id}`; if (!acquired.has(key)) acquired.set(key, Number(snap.acquired_value)); }
    const rows = await w.q<{ squad_id: string; sold_player_id: string; price: string; gamer_id: string; number: number; season: string }>(
      `select x.squad_id,x.sold_player_id,x.price,sq.gamer_id,d.number,se.name season from (
         select squad_id,sold_player_id,sold_value price,matchday_id from direct_transfers where status='completed'
         union all select squad_id,sold_player_id,submitted_sold_value,matchday_id from mercado_orders where status='executed') x
       join squads sq on sq.id=x.squad_id join matchdays d on d.id=x.matchday_id join seasons se on se.id=d.season_id`);
    for (const row of rows) {
      const base = acquired.get(`${row.squad_id}:${row.sold_player_id}`);
      if (base === undefined || !keep(row.season)) continue;
      add(totals, row.gamer_id, row.season, num(row.number), Number(row.price) - base, row.gamer_id);
    }
  }
  return [...totals.values()];
}

function referenceRanking(entries: Entry[], viewer?: string): { ranked: Entry[]; records: Ref[] } {
  const ranked = entries.filter((entry) => entry.amount > 0).sort((a, b) => b.amount - a.amount || a.key.localeCompare(b.key));
  const toRef = (entry: Entry, index: number): Ref => ({ rank: index + 1, key: entry.key, gamerId: entry.gamerId, amount: entry.amount, isMe: Boolean(viewer && entry.gamerId === viewer) });
  const records = ranked.slice(0, 10).map(toRef);
  if (viewer && !records.some((record) => record.isMe)) {
    const index = ranked.findIndex((entry) => entry.gamerId === viewer);
    if (index >= 0) records.push(toRef(ranked[index], index));
  }
  return { ranked, records };
}

type SqlRow = { category: string; rank: number; entity_id: string; gamer_id: string | null; username: string | null; avatar_url: string | null; last_name: string | null; club_name: string | null; season_name: string; matchday_number: number | null; amount: string; is_me: boolean };
async function sqlRecords(category: Category | null, scope: Scope, viewer?: string, season?: string) {
  return w.q<SqlRow>("select * from public.hall_of_fame($1,$2,$3,$4)", [scope, season ?? null, viewer ?? null, category]);
}
const asRef = (row: SqlRow): Ref => ({ rank: row.rank, key: keyOf(row.entity_id, row.season_name, row.matchday_number), gamerId: row.gamer_id ?? undefined, amount: Number(row.amount), isMe: row.is_me });

test("the seed is larger than the API row cap for every source table", async () => {
  const [counts] = await w.q<{ effects: string; orders: string; transfers: string; snapshots: string }>(
    "select (select count(*) from settlement_player_effects) effects,(select count(*) from mercado_orders where status='executed') orders,(select count(*) from direct_transfers) transfers,(select count(*) from matchday_squad_snapshots) snapshots");
  assert.ok(Number(counts.effects) > 1000 && Number(counts.orders) > 1000 && Number(counts.snapshots) > 1000, JSON.stringify(counts));
  assert.ok(Number(counts.transfers) > 500, JSON.stringify(counts));
});

for (const scope of ["day", "season"] as const) for (const category of CATEGORIES) {
  test(`${category} (${scope}) matches the former aggregation: top 10, order, ties and viewer rank`, async () => {
    const entries = await referenceEntries(category, scope);
    const { ranked, records } = referenceRanking(entries);
    assert.ok(ranked.length > 10, `enough ranked entries (${ranked.length})`);
    assert.deepEqual((await sqlRecords(category, scope)).map(asRef), records, "anonymous view");

    if (category.startsWith("managers.")) {
      // A viewer whose best entry is outside the top 10 gets it appended with its true rank.
      const outsider = ranked.slice(10).map((entry) => entry.gamerId!).find((id) => !ranked.slice(0, 10).some((entry) => entry.gamerId === id));
      assert.ok(outsider, "some gamer ranks only outside the top 10");
      const expected = referenceRanking(entries, outsider).records;
      const rows = await sqlRecords(category, scope, outsider);
      assert.deepEqual(rows.map(asRef), expected);
      assert.equal(rows.length, 11);
      assert.equal(rows[10].rank, ranked.findIndex((entry) => entry.gamerId === outsider) + 1, "viewer's own rank");
      assert.ok(rows[10].is_me && rows[10].rank > 10);
      // A viewer already in the top 10 is flagged in place, with no extra row.
      const insider = ranked[2].gamerId!;
      const inRows = await sqlRecords(category, scope, insider);
      assert.deepEqual(inRows.map(asRef), referenceRanking(entries, insider).records);
      assert.equal(inRows.length, 10);
      // Display columns come from the profile.
      const [profile] = await w.q<{ username: string; avatar_url: string | null }>("select username,avatar_url from profiles where id=$1", [rows[0].gamer_id]);
      assert.deepEqual([rows[0].username, rows[0].avatar_url], [profile.username, profile.avatar_url]);
    } else {
      const rows = await sqlRecords(category, scope, ranked[0].gamerId);
      assert.ok(rows.every((row) => row.gamer_id === null && !row.is_me && row.last_name && row.club_name), "player rows carry name and club, never isMe");
    }
  });
}

test("season filter, all-categories call and unknown inputs", async () => {
  const entries = await referenceEntries("managers.perfs", "season", "2025/2026");
  assert.deepEqual((await sqlRecords("managers.perfs", "season", undefined, season2)).map(asRef), referenceRanking(entries).records);
  const all = await sqlRecords(null, "day");
  assert.deepEqual([...new Set(all.map((row) => row.category))].sort(), [...CATEGORIES].sort());
  for (const category of CATEGORIES) assert.deepEqual(all.filter((row) => row.category === category).map(asRef), (await sqlRecords(category, "day")).map(asRef));
  await assert.rejects(db.query("select * from public.hall_of_fame('day',null,null,'joueurs.mercato')"), /UNKNOWN_HOF_CATEGORY/);
  await assert.rejects(db.query("select * from public.hall_of_fame('week',null,null,'managers.perfs')"), /INVALID_HOF_SCOPE/);
});
