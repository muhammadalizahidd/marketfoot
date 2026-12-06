/**
 * Replaces the active season's made-up fixtures with real Ligue 1 results (docs/REAL_RESULTS_PLAN.md).
 * Completed settlements are kept as paid: the database's rollback guard refuses to undo them once later
 * ledger activity (resets, allocations, transfers) exists, so their matchdays stay "settled".
 *
 *   npx tsx scripts/load-real-results.ts [data.txt]            dry run: prints what would change
 *   npx tsx scripts/load-real-results.ts [data.txt] --apply    backs up to backups/, then applies in one transaction
 *
 * Data file lines: J<n>|YYYY-MM-DD|HH:MM (Paris, blank = 20:45)|Home|hg|ag|Away   ('-' goals = not played yet).
 */
import fs from "node:fs";
import pg from "pg";

const CLUBS: Record<string, string> = {
  PSG: "Paris Saint-Germain", Lens: "RC Lens", Monaco: "AS Monaco", Rennes: "Stade Rennais FC", Lyon: "Olympique Lyonnais",
  Marseille: "Olympique de Marseille", Lille: "Lille OSC", Nice: "OGC Nice", Lorient: "FC Lorient", Troyes: "ESTAC Troyes", "Le Mans": "Le Mans FC",
  Brest: "Stade Brestois 29", Strasbourg: "Strasbourg", Toulouse: "Toulouse FC", "Paris FC": "Paris FC", Auxerre: "AJ Auxerre", Angers: "Angers SCO", "Le Havre": "Le Havre AC",
};

type Fixture = { day: number; kickoff: Date; home: string; away: string; hg: number | null; ag: number | null };

/** "2026-08-21" + "20:45" in Europe/Paris → UTC instant (handles summer/winter time). */
function parisToUtc(date: string, time: string): Date {
  const [h, m] = (time || "20:45").split(":").map(Number);
  for (const offset of [2, 1]) {
    const guess = new Date(`${date}T${String(h - offset).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`);
    if (h - offset < 0) continue;
    const local = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(guess);
    if (local === `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`) return guess;
  }
  throw new Error(`Cannot convert ${date} ${time}`);
}

function readFixtures(file: string): Fixture[] {
  return fs.readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#")).map((line) => {
    const [d, date, time, home, hg, ag, away] = line.split("|").map((s) => s.trim());
    if (!CLUBS[home] || !CLUBS[away]) throw new Error(`Unknown club in: ${line}`);
    const goals = (g: string) => (g === "-" ? null : Number(g));
    return { day: Number(d.replace(/^J/, "")), kickoff: parisToUtc(date, time), home: CLUBS[home], away: CLUBS[away], hg: goals(hg), ag: goals(ag) };
  });
}

async function main() {
  const apply = process.argv.includes("--apply");
  const file = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "scripts/data/ligue1-2026-27-results.txt";
  const fixtures = readFixtures(file);
  const days = [...new Set(fixtures.map((f) => f.day))].sort((a, b) => a - b);
  for (const d of days) {
    const teams = fixtures.filter((f) => f.day === d).flatMap((f) => [f.home, f.away]);
    if (teams.length !== 18 || new Set(teams).size !== 18) throw new Error(`J${d}: each of the 18 clubs must play exactly once`);
  }
  const played = fixtures.filter((f) => f.hg !== null);
  const expectedPoints = new Map<string, number>();
  for (const f of played) {
    expectedPoints.set(f.home, (expectedPoints.get(f.home) ?? 0) + (f.hg! > f.ag! ? 3 : f.hg === f.ag ? 1 : 0));
    expectedPoints.set(f.away, (expectedPoints.get(f.away) ?? 0) + (f.ag! > f.hg! ? 3 : f.hg === f.ag ? 1 : 0));
  }

  const env = fs.readFileSync(".env.local", "utf8").split(/\r?\n/).find((x) => x.startsWith("DATABASE_URL="));
  if (!env) throw new Error("DATABASE_URL missing in .env.local");
  const url = new URL(env.slice(13).trim().replace(/^['"]|['"]$/g, ""));
  const ref = url.hostname.replace(/^db\./, "").split(".")[0];
  const db = new pg.Client({ host: "aws-0-ap-southeast-1.pooler.supabase.com", port: 5432, user: `postgres.${ref}`, password: decodeURIComponent(url.password), database: "postgres", ssl: { rejectUnauthorized: false } });
  await db.connect();
  try {
    const season = (await db.query("select id, name from seasons where status = 'active' limit 1")).rows[0];
    if (!season) throw new Error("No active season");
    const clubId = new Map(((await db.query("select id, name from clubs")).rows as { id: string; name: string }[]).map((c) => [c.name, c.id]));
    for (const name of Object.values(CLUBS)) if (!clubId.has(name)) throw new Error(`Club missing: ${name}`);
    const matchdays = (await db.query("select id, number, status from matchdays where season_id = $1 order by number", [season.id])).rows as { id: string; number: number; status: string }[];
    const settlements = (await db.query(`select s.id, d.number from matchday_settlements s join matchdays d on d.id = s.matchday_id
      where d.season_id = $1 and s.status = 'completed' order by d.number desc`, [season.id])).rows as { id: string; number: number }[];
    const counts = (await db.query(`select (select count(*) from matches x join matchdays d on d.id = x.matchday_id where d.season_id = $1) matches,
      (select count(*) from player_match_stats p join matches x on x.id = p.match_id join matchdays d on d.id = x.matchday_id where d.season_id = $1) stats,
      (select count(*) from predictions p join matches x on x.id = p.match_id join matchdays d on d.id = x.matchday_id where d.season_id = $1) predictions`, [season.id])).rows[0];

    console.log(`Season: ${season.name}`);
    console.log(`Settled matchdays kept as paid: ${settlements.map((s) => `J${s.number}`).join(", ") || "none"}`);
    console.log(`Made-up data to remove: ${counts.matches} matches, ${counts.stats} player stat lines, ${counts.predictions} pronostics`);
    console.log(`Matchdays: reuse ${matchdays.filter((m) => days.includes(m.number)).map((m) => `J${m.number}`).join(", ")}; create ${days.filter((d) => !matchdays.some((m) => m.number === d)).map((d) => `J${d}`).join(", ")}`);
    const beyond = matchdays.filter((m) => !days.includes(m.number));
    if (beyond.length) throw new Error(`Matchdays not in the file would keep made-up data: ${beyond.map((m) => `J${m.number}`).join(", ")}`);
    console.log(`Real matches to insert: ${fixtures.length} (${played.length} with a score)`);
    if (!apply) { console.log("\nDry run: nothing written. Add --apply to run it."); return; }

    // backup
    fs.mkdirSync("backups", { recursive: true });
    const backup: Record<string, unknown[]> = {};
    for (const t of ["matchdays", "matches", "player_match_stats", "predictions", "prediction_results", "matchday_settlements", "financial_ledger", "gamer_finances", "players", "ranking_snapshots", "gamer_honours", "player_value_history"])
      backup[t] = (await db.query(`select * from public.${t}`)).rows;
    const backupFile = `backups/results-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    fs.writeFileSync(backupFile, JSON.stringify(backup));
    console.log(`Backup: ${backupFile}`);

    await db.query("begin");
    try {
      await db.query("set local statement_timeout = '10min'");
      await db.query("set local lock_timeout = '30s'");
      const admin = (await db.query("select id from profiles where role = 'admin' order by created_at limit 1")).rows[0];
      const settledDays = new Set(settlements.map((s) => s.number));

      // 1. remove made-up match data (player_match_stats cascades with the matches)
      await db.query(`delete from predictions where match_id in (select x.id from matches x join matchdays d on d.id = x.matchday_id where d.season_id = $1)`, [season.id]);
      await db.query(`update matches set sheet_status = 'none' where matchday_id in (select id from matchdays where season_id = $1)`, [season.id]);
      const removed = await db.query(`delete from matches where matchday_id in (select id from matchdays where season_id = $1)`, [season.id]);

      // 2. matchdays: reuse existing rows, create the missing ones; window = 3 days before the first kick-off
      const dayId = new Map(matchdays.map((m) => [m.number, m.id]));
      for (const d of days) {
        const first = new Date(Math.min(...fixtures.filter((f) => f.day === d).map((f) => f.kickoff.getTime())));
        const opens = new Date(first.getTime() - 3 * 24 * 3600 * 1000);
        if (dayId.has(d)) await db.query("update matchdays set status = $4, opens_at = $2, closes_at = $3 where id = $1", [dayId.get(d), opens, first, settledDays.has(d) ? "settled" : "closed"]);
        else dayId.set(d, (await db.query("insert into matchdays (season_id, number, status, opens_at, closes_at) values ($1, $2, 'closed', $3, $4) returning id", [season.id, d, opens, first])).rows[0].id);
      }

      // 3. real matches
      for (const f of fixtures)
        await db.query("insert into matches (matchday_id, home_club_id, away_club_id, kickoff_at, home_score, away_score) values ($1,$2,$3,$4,$5,$6)",
          [dayId.get(f.day), clubId.get(f.home), clubId.get(f.away), f.kickoff, f.hg, f.ag]);

      // 4. checks
      const rows = (await db.query(`select c.name, x.home_club_id, x.away_club_id, x.home_score, x.away_score from matches x
        join matchdays d on d.id = x.matchday_id join clubs c on c.id = x.home_club_id where d.season_id = $1`, [season.id])).rows;
      if (rows.length !== fixtures.length) throw new Error(`Expected ${fixtures.length} matches, found ${rows.length}`);
      const pts = new Map<string, number>();
      const nameOf = new Map([...clubId].map(([n, id]) => [id, n]));
      for (const r of rows) if (r.home_score !== null) {
        const h = nameOf.get(r.home_club_id)!, a = nameOf.get(r.away_club_id)!;
        pts.set(h, (pts.get(h) ?? 0) + (r.home_score > r.away_score ? 3 : r.home_score === r.away_score ? 1 : 0));
        pts.set(a, (pts.get(a) ?? 0) + (r.away_score > r.home_score ? 3 : r.home_score === r.away_score ? 1 : 0));
      }
      for (const [club, p] of expectedPoints) if (pts.get(club) !== p) throw new Error(`Points mismatch for ${club}: ${pts.get(club)} vs ${p}`);

      await db.query("insert into admin_audit_log (actor_id, action, entity_type, entity_id, after_state) values ($1, 'season.real_results', 'season', $2, $3)",
        [admin?.id ?? null, season.id, JSON.stringify({ file, settlementsKept: settlements.length, removedMatches: removed.rowCount, insertedMatches: fixtures.length, played: played.length, backup: backupFile })]);
      await db.query("commit");
      console.log(`Applied: ${removed.rowCount} made-up matches removed, ${fixtures.length} real matches inserted; ${settlements.length} settled matchdays kept as paid.`);
    } catch (e) {
      await db.query("rollback");
      throw e;
    }
  } finally {
    await db.end();
  }
}

main().catch((e) => { console.error("FAILED:", e instanceof Error ? e.message : e); process.exitCode = 1; });
