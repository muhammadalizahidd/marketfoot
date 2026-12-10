/**
 * Imports a Ligue 1 player file ("Club | Joueur | Poste | Valeur calculée (M€)") into the active season.
 * Plan: docs/PLAYERS_IMPORT_PLAN.md.
 *
 *   npx tsx scripts/import-players-xlsx.ts <file.xlsx>            dry run: writes docs/PLAYERS_IMPORT_DRYRUN.md, changes nothing
 *   npx tsx scripts/import-players-xlsx.ts <file.xlsx> --apply    backs up to backups/, then applies everything in one transaction
 *
 * Connects through the Supabase IPv4 pooler with DATABASE_URL from .env.local (the direct db.* host does not resolve here).
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import pg from "pg";

type Position = "GK" | "DF" | "MF" | "FW";
type FileRow = { line: number; club: string; name: string; last: string; initials: string; position: Position; value: number };
type DbPlayer = { id: string; club_id: string; first_name: string; last_name: string; position: Position; is_active: boolean; marketfoot_value: number; vm_value: number; real_value: number };

const MAX_PER_CLUB = 4;
const REASON = `import xlsx ${new Date().toISOString().slice(0, 10)}`;
const CLUBS: Record<string, string> = {
  PSG: "Paris Saint-Germain", Lens: "RC Lens", Monaco: "AS Monaco", Rennes: "Stade Rennais FC", Lyon: "Olympique Lyonnais",
  Marseille: "Olympique de Marseille", Lille: "Lille OSC", Nice: "OGC Nice", Lorient: "FC Lorient", Troyes: "ESTAC Troyes", "Le Mans": "Le Mans FC",
  "Stade Brestois 29": "Stade Brestois 29", Strasbourg: "Strasbourg", "Toulouse FC": "Toulouse FC", "Paris FC": "Paris FC",
  "AJ Auxerre": "AJ Auxerre", "Angers SCO": "Angers SCO", "Le Havre AC": "Le Havre AC",
};
const POSITIONS: Record<string, Position> = { G: "GK", D: "DF", M: "MF", A: "FW" };

// ---------------------------------------------------------------- xlsx (zip of XML) reader, first sheet only
function unzip(buf: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error("Not an xlsx (zip) file");
  let p = buf.readUInt32LE(eocd + 16);
  const count = buf.readUInt16LE(eocd + 10);
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32), local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    files.set(name, method === 8 ? zlib.inflateRawSync(data) : data);
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}
const xmlText = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
function readSheet(file: string): string[][] {
  const zip = unzip(fs.readFileSync(file));
  const shared = [...(zip.get("xl/sharedStrings.xml")?.toString("utf8") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)]
    .map((m) => xmlText([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")));
  const sheetName = [...zip.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
  const xml = zip.get(sheetName)!.toString("utf8");
  const rows: string[][] = [];
  for (const row of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    for (const c of row[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const col = [...c[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const v = /<v>([\s\S]*?)<\/v>/.exec(c[3] ?? "")?.[1] ?? /<t[^>]*>([\s\S]*?)<\/t>/.exec(c[3] ?? "")?.[1] ?? "";
      cells[col] = /t="s"/.test(c[2]) ? shared[Number(v)] : xmlText(v);
    }
    rows.push(Array.from(cells, (x) => x ?? ""));
  }
  return rows;
}

// ---------------------------------------------------------------- names
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");
/** "Dembélé O." → {last: "Dembélé", initials: "O."}; "A. Mille" → {last: "Mille", initials: "A."}; "Todibo JC." → initials "JC.". */
function splitName(raw: string) {
  const n = raw.trim().replace(/\s+/g, " ");
  let m = /^((?:[A-ZÀ-Ý][a-z]?\.)+)\s+(.+)$/.exec(n);
  if (m) return { last: m[2], initials: m[1] };
  m = /^(.+?)\s+([A-ZÀ-Ý]+\.(?:[A-ZÀ-Ý]+\.)*)$/.exec(n);
  if (m) return { last: m[1], initials: m[2] };
  return { last: n, initials: "" };
}
/** Whole euros (client decision 8 Dec): a value with cents makes the 10 % / 8 % transfer tax fall on fractions of a cent, which the rules refuse. */
const euros = (mEuros: number) => Math.round(mEuros * 1e6);
const fmt = (v: number) => `${(v / 1e6).toFixed(2)} M€`;

// ---------------------------------------------------------------- main
async function main() {
  const file = process.argv[2];
  const apply = process.argv.includes("--apply");
  if (!file) throw new Error("usage: tsx scripts/import-players-xlsx.ts <file.xlsx> [--apply]");

  const [header, ...body] = readSheet(file);
  if (!/club/i.test(header[0]) || !/joueur/i.test(header[1]) || !/poste/i.test(header[2]) || !/valeur/i.test(header[3])) throw new Error(`Unexpected columns: ${header.join(" | ")}`);
  const problems: string[] = [];
  const rows: FileRow[] = [];
  const seen = new Map<string, FileRow>();
  body.forEach((r, i) => {
    const line = i + 2;
    if (!r.some(Boolean)) return;
    const [club, name, poste, valeur] = r;
    const position = POSITIONS[poste?.trim().toUpperCase()];
    const value = Number(valeur);
    if (!CLUBS[club?.trim()]) return problems.push(`line ${line}: unknown club "${club}"`);
    if (!position) return problems.push(`line ${line}: unknown position "${poste}"`);
    if (!Number.isFinite(value) || value <= 0) return problems.push(`line ${line}: bad value "${valeur}"`);
    const row: FileRow = { line, club: CLUBS[club.trim()], name: name.trim(), ...splitName(name), position, value: euros(value) };
    const key = `${row.club}|${norm(row.name)}|${position}`;
    if (seen.has(key)) { problems.push(`line ${line}: duplicate of line ${seen.get(key)!.line} (${row.name}, ${club}); first one kept`); return; }
    seen.set(key, row); rows.push(row);
  });

  const env = fs.readFileSync(".env.local", "utf8").split(/\r?\n/).find((x) => x.startsWith("DATABASE_URL="));
  if (!env) throw new Error("DATABASE_URL missing in .env.local");
  const url = new URL(env.slice(13).trim().replace(/^['"]|['"]$/g, ""));
  const ref = url.hostname.replace(/^db\./, "").split(".")[0];
  const db = new pg.Client({ host: "aws-0-ap-southeast-1.pooler.supabase.com", port: 5432, user: `postgres.${ref}`, password: decodeURIComponent(url.password), database: "postgres", ssl: { rejectUnauthorized: false } });
  await db.connect();
  try {
    const season = (await db.query("select id, name from seasons where status = 'active' limit 1")).rows[0];
    if (!season) throw new Error("No active season");
    const clubs = (await db.query("select id, name from clubs")).rows as { id: string; name: string }[];
    const clubId = new Map(clubs.map((c) => [c.name, c.id]));
    const clubName = new Map(clubs.map((c) => [c.id, c.name]));
    for (const name of Object.values(CLUBS)) if (!clubId.has(name)) throw new Error(`Club missing in database: ${name}`);
    const players = ((await db.query("select id, club_id, first_name, last_name, position, is_active, marketfoot_value, vm_value, real_value from players")).rows as DbPlayer[])
      .map((p) => ({ ...p, marketfoot_value: Number(p.marketfoot_value), vm_value: Number(p.vm_value), real_value: Number(p.real_value) }));
    const members = (await db.query(`select m.squad_id, m.player_id, m.is_starter, m.is_captain, coalesce(p.username, s.name) as owner
      from squad_members m join squads s on s.id = m.squad_id left join profiles p on p.id = s.gamer_id`)).rows as { squad_id: string; player_id: string; is_starter: boolean; is_captain: boolean; owner: string }[];
    const captains = (await db.query(`select ca.squad_id, ca.matchday_id, ca.player_id, m.number from captain_assignments ca
      join matchdays m on m.id = ca.matchday_id where m.season_id = $1 and m.status <> 'settled'`, [season.id])).rows as { squad_id: string; matchday_id: string; player_id: string; number: number }[];

    // ---------------- 1. match file rows to existing players (surname + first initial, accents ignored)
    const byId = new Map(players.map((p) => [p.id, p]));
    const claimed = new Set<string>();
    const updates: { row: FileRow; player: DbPlayer; how: string }[] = [];
    const inserts: FileRow[] = [];
    const ambiguous: string[] = [];
    for (const row of rows) {
      const last = norm(row.last), initial = norm(row.initials).charAt(0);
      const bySurname = players.filter((p) => !claimed.has(p.id) && (norm(p.last_name) === last || norm(p.first_name + p.last_name) === last));
      const byFirst = players.filter((p) => !claimed.has(p.id) && norm(p.first_name) === last && p.position === row.position); // single-name players: "Vitinha V." ↔ Vitinha Ferreira
      let hits = bySurname.filter((p) => !initial || !p.first_name || norm(p.first_name).charAt(0) === initial);
      let how = "surname + initial";
      if (hits.length > 1) { const same = hits.filter((p) => p.club_id === clubId.get(row.club)); if (same.length === 1) { hits = same; how += " + club"; } }
      if (!hits.length && byFirst.length === 1) { hits = byFirst; how = "single name (first name) + position"; }
      if (hits.length > 1) { ambiguous.push(`${row.name} (${row.club}): ${hits.map((p) => `${p.first_name} ${p.last_name} [${clubName.get(p.club_id)}]`).join(", ")} — imported as a new player`); inserts.push(row); continue; }
      if (hits.length === 1) { claimed.add(hits[0].id); updates.push({ row, player: hits[0], how }); }
      else inserts.push(row);
    }
    const deactivate = players.filter((p) => !claimed.has(p.id) && p.is_active);

    // ---------------- 2. the player pool after the import (new players get temporary ids)
    type Pool = { id: string; club_id: string; position: Position; value: number; label: string; fresh: boolean };
    const pool = new Map<string, Pool>();
    for (const u of updates) pool.set(u.player.id, { id: u.player.id, club_id: clubId.get(u.row.club)!, position: u.row.position, value: u.row.value, label: `${u.player.first_name} ${u.player.last_name}`.trim(), fresh: false });
    inserts.forEach((r, i) => pool.set(`new:${i}`, { id: `new:${i}`, club_id: clubId.get(r.club)!, position: r.position, value: r.value, label: `${r.initials} ${r.last}`.trim(), fresh: true }));
    const inactive = new Set(deactivate.map((p) => p.id));

    // ---------------- 3. squad replacements (same position, closest value, max 4 per club)
    const squads = new Map<string, { owner: string; ids: string[] }>();
    for (const m of members) { const s = squads.get(m.squad_id) ?? { owner: m.owner, ids: [] }; s.ids.push(m.player_id); squads.set(m.squad_id, s); }
    const swaps: { squad_id: string; owner: string; out: string; in: string; reason: string; outValue: number; inValue: number }[] = [];
    const squadSummary: { owner: string; before: number; after: number; swaps: number }[] = [];
    const unfilled: string[] = [];
    const describe = (id: string) => { const p = pool.get(id); if (p) return `${p.label} (${p.position}, ${clubName.get(p.club_id)})`; const d = byId.get(id)!; return `${d.first_name} ${d.last_name} (${d.position}, ${clubName.get(d.club_id)})`; };
    for (const [squadId, squad] of squads) {
      const before = squad.ids.reduce((s, id) => s + (byId.get(id)?.marketfoot_value ?? 0), 0);
      const current = new Set(squad.ids);
      const clubCount = () => { const c = new Map<string, number>(); for (const id of current) { const p = pool.get(id); if (p) c.set(p.club_id, (c.get(p.club_id) ?? 0) + 1); } return c; };
      const replace = (outId: string, reason: string) => {
        const out = byId.get(outId)!; current.delete(outId);
        const counts = clubCount();
        const pick = [...pool.values()].filter((c) => c.position === out.position && !current.has(c.id) && (counts.get(c.club_id) ?? 0) < MAX_PER_CLUB)
          .sort((a, b) => Math.abs(a.value - out.marketfoot_value) - Math.abs(b.value - out.marketfoot_value) || a.label.localeCompare(b.label))[0];
        if (!pick) { unfilled.push(`${squad.owner}: no ${out.position} available to replace ${describe(outId)}`); current.add(outId); return; }
        current.add(pick.id);
        swaps.push({ squad_id: squadId, owner: squad.owner, out: outId, in: pick.id, reason, outValue: out.marketfoot_value, inValue: pick.value });
      };
      for (const id of squad.ids.filter((id) => inactive.has(id))) replace(id, "not in file");
      // A player whose position changes would break the 3-6-5-5 shape: swap him for one of his old position.
      for (const id of squad.ids.filter((id) => pool.has(id) && pool.get(id)!.position !== byId.get(id)!.position)) replace(id, `position changed (${byId.get(id)!.position} → ${pool.get(id)!.position})`);
      for (const [club, n] of clubCount()) {
        if (n <= MAX_PER_CLUB) continue;
        const excess = [...current].filter((id) => pool.get(id)?.club_id === club).sort((a, b) => pool.get(a)!.value - pool.get(b)!.value).slice(0, n - MAX_PER_CLUB);
        for (const id of excess) replace(id, `club limit (${clubName.get(club)} > ${MAX_PER_CLUB})`);
      }
      const after = [...current].reduce((s, id) => s + (pool.get(id)?.value ?? byId.get(id)!.marketfoot_value), 0);
      squadSummary.push({ owner: squad.owner, before, after, swaps: swaps.filter((s) => s.squad_id === squadId).length });
    }
    const captainMoves = captains.flatMap((c) => { const s = swaps.find((w) => w.squad_id === c.squad_id && w.out === c.player_id); return s ? [{ ...c, to: s.in }] : []; });

    // ---------------- report
    const valueChanges = updates.filter((u) => u.row.value !== u.player.marketfoot_value);
    const clubMoves = updates.filter((u) => clubId.get(u.row.club) !== u.player.club_id);
    const positionChanges = updates.filter((u) => u.row.position !== u.player.position);
    const lines: string[] = [];
    const out = (s = "") => lines.push(s);
    out(`# Player import — ${apply ? "APPLIED" : "dry run"} (${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC)`);
    out(); out(`File: \`${path.basename(file)}\` · season: **${season.name}** (active) · plan: [PLAYERS_IMPORT_PLAN.md](PLAYERS_IMPORT_PLAN.md)`);
    out(); out(apply ? "Everything below was written to the database in one transaction (backup in `backups/`)." : "**Nothing was written to the database.** Run with `--apply` to make these changes.");
    out(); out("## Summary"); out();
    out("| | Count |"); out("|---|---|");
    out(`| Rows in file | ${body.filter((r) => r.some(Boolean)).length} |`);
    out(`| Rows skipped (see problems) | ${problems.length} |`);
    out(`| Existing players updated | ${updates.length} (value changes ${valueChanges.length}, club moves ${clubMoves.length}, position changes ${positionChanges.length}) |`);
    out(`| New players | ${inserts.length} |`);
    out(`| Players deactivated (not in file) | ${deactivate.length} |`);
    out(`| Active players after import | ${updates.length + inserts.length} |`);
    out(`| Squad replacements | ${swaps.length} in ${new Set(swaps.map((s) => s.squad_id)).size} of ${squads.size} squads |`);
    out(`| Captain picks moved (unsettled matchdays) | ${captainMoves.length} |`);
    out(`| Replacements that could not be made | ${unfilled.length} |`);
    if (problems.length) { out(); out("## Problems in the file"); out(); problems.forEach((p) => out(`- ${p}`)); }
    if (ambiguous.length) { out(); out("## Ambiguous names (not matched, imported as new)"); out(); ambiguous.forEach((p) => out(`- ${p}`)); }
    if (unfilled.length) { out(); out("## Replacements that could not be made"); out(); unfilled.forEach((p) => out(`- ${p}`)); }
    out(); out("## Existing players updated"); out();
    out("| File name | Matched player | How | Club | Position | Value |"); out("|---|---|---|---|---|---|");
    for (const u of updates.sort((a, b) => a.row.club.localeCompare(b.row.club) || a.row.last.localeCompare(b.row.last))) {
      const oldClub = clubName.get(u.player.club_id)!;
      out(`| ${u.row.name} | ${u.player.first_name} ${u.player.last_name} | ${u.how} | ${oldClub === u.row.club ? u.row.club : `**${oldClub} → ${u.row.club}**`} | ${u.player.position === u.row.position ? u.row.position : `**${u.player.position} → ${u.row.position}**`} | ${fmt(u.player.marketfoot_value)} → ${fmt(u.row.value)} |`);
    }
    out(); out("## Players deactivated (not in the file)"); out();
    const owners = (id: string) => members.filter((m) => m.player_id === id).length;
    for (const p of deactivate.sort((a, b) => (clubName.get(a.club_id) ?? "").localeCompare(clubName.get(b.club_id) ?? "") || a.last_name.localeCompare(b.last_name)))
      out(`- ${p.first_name} ${p.last_name} (${p.position}, ${clubName.get(p.club_id)}, ${fmt(p.marketfoot_value)}) — in ${owners(p.id)} squad(s)`);
    out(); out("## Squad replacements"); out();
    out("| Gamer | Out | In | Why | Value out → in |"); out("|---|---|---|---|---|");
    for (const s of [...swaps].sort((a, b) => a.owner.localeCompare(b.owner))) out(`| ${s.owner} | ${describe(s.out)} | ${describe(s.in)} | ${s.reason} | ${fmt(s.outValue)} → ${fmt(s.inValue)} |`);
    if (captainMoves.length) { out(); out("## Captain picks moved"); out(); captainMoves.forEach((c) => out(`- ${squads.get(c.squad_id)!.owner}, J${c.number}: ${describe(c.player_id)} → ${describe(c.to)}`)); }
    out(); out("## Squad values before → after"); out();
    out("| Gamer | Before | After | Replacements |"); out("|---|---|---|---|");
    for (const s of squadSummary.sort((a, b) => a.owner.localeCompare(b.owner))) out(`| ${s.owner} | ${fmt(s.before)} | ${fmt(s.after)} | ${s.swaps} |`);
    out(); out("## New players"); out();
    out("| Club | Player | Position | Value |"); out("|---|---|---|---|");
    for (const r of [...inserts].sort((a, b) => a.club.localeCompare(b.club) || b.value - a.value)) out(`| ${r.club} | ${r.initials} ${r.last} | ${r.position} | ${fmt(r.value)} |`);
    const reportFile = apply ? "docs/PLAYERS_IMPORT_APPLIED.md" : "docs/PLAYERS_IMPORT_DRYRUN.md";
    console.log(lines.slice(0, 22).join("\n"));
    if (!apply) { fs.writeFileSync(reportFile, lines.join("\n") + "\n"); console.log(`\nReport: ${reportFile}`); return; }
    if (unfilled.length) throw new Error("Some replacements could not be made; fix the file or the rules first.");

    // ---------------- apply
    fs.mkdirSync("backups", { recursive: true });
    const backup: Record<string, unknown[]> = {};
    for (const t of ["players", "season_players", "squad_members", "captain_assignments", "player_value_history"]) backup[t] = (await db.query(`select * from public.${t}`)).rows;
    const backupFile = `backups/players-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    fs.writeFileSync(backupFile, JSON.stringify(backup));
    console.log(`Backup: ${backupFile}`);

    await db.query("begin");
    try {
      await db.query("set local statement_timeout = '10min'"); await db.query("set local lock_timeout = '30s'");
      const realId = new Map<string, string>();
      for (const u of updates) {
        const { row, player } = u;
        await db.query("update players set club_id=$2, position=$3, vm_value=$4, real_value=$4, marketfoot_value=$4, is_active=true, updated_at=now() where id=$1", [player.id, clubId.get(row.club), row.position, row.value]);
        if (row.value !== player.marketfoot_value) await db.query("insert into player_value_history (player_id, value_kind, previous_value, next_value, reason) values ($1,'marketfoot_value',$2,$3,$4)", [player.id, player.marketfoot_value, row.value, REASON]);
        if (row.value !== player.real_value) await db.query("insert into player_value_history (player_id, value_kind, previous_value, next_value, reason) values ($1,'real_value',$2,$3,$4)", [player.id, player.real_value, row.value, REASON]);
        realId.set(player.id, player.id);
      }
      for (const [i, r] of inserts.entries()) {
        const { rows: [p] } = await db.query("insert into players (club_id, first_name, last_name, position, vm_value, real_value, marketfoot_value, is_active) values ($1,$2,$3,$4,$5,$5,$5,true) returning id", [clubId.get(r.club), r.initials, r.last, r.position, r.value]);
        realId.set(`new:${i}`, p.id);
      }
      if (deactivate.length) await db.query("update players set is_active=false, updated_at=now() where id = any($1::uuid[])", [deactivate.map((p) => p.id)]);
      for (const s of swaps) {
        const newId = realId.get(s.in)!;
        await db.query("update squad_members set player_id=$3, acquired_value=$4, acquired_at=now() where squad_id=$1 and player_id=$2", [s.squad_id, s.out, newId, pool.get(s.in)!.value]);
      }
      for (const c of captainMoves) await db.query("update captain_assignments set player_id=$3 where squad_id=$1 and matchday_id=$2", [c.squad_id, c.matchday_id, realId.get(c.to)]);
      for (const [poolId, p] of pool) await db.query(`insert into season_players (season_id, player_id, club_id, start_value) values ($1,$2,$3,$4)
        on conflict (season_id, player_id) do update set club_id=excluded.club_id, start_value=excluded.start_value`, [season.id, realId.get(poolId), p.club_id, p.value]);
      if (deactivate.length) await db.query("delete from season_players where season_id=$1 and player_id = any($2::uuid[])", [season.id, deactivate.map((p) => p.id)]);
      const admin = (await db.query("select id from profiles where role = 'admin' order by created_at limit 1")).rows[0];
      await db.query("insert into admin_audit_log (actor_id, action, entity_type, entity_id, after_state) values ($1, 'players.import_xlsx', 'season', $2, $3)", [admin?.id ?? null, season.id, JSON.stringify({ file: path.basename(file), updated: updates.length, inserted: inserts.length, deactivated: deactivate.length, swaps: swaps.length, captainMoves: captainMoves.length, backup: backupFile })]);

      // checks inside the transaction: any failure rolls everything back
      const bad = (await db.query(`select s.id from squads s join squad_members m on m.squad_id=s.id join players p on p.id=m.player_id
        group by s.id having count(*) <> 19 or bool_or(not p.is_active)
        or count(*) filter (where p.position='GK') <> 3 or count(*) filter (where p.position='DF') <> 6 or count(*) filter (where p.position='MF') <> 5 or count(*) filter (where p.position='FW') <> 5
        or exists (select 1 from squad_members m2 join players p2 on p2.id=m2.player_id where m2.squad_id=s.id group by p2.club_id having count(*) > ${MAX_PER_CLUB})`)).rows;
      if (bad.length) throw new Error(`${bad.length} squad(s) fail the 19 / 3-6-5-5 / ${MAX_PER_CLUB}-per-club / active-only check`);
      await db.query("commit");
      fs.writeFileSync(reportFile, lines.join("\n") + "\n");
      console.log(`Applied. Report: ${reportFile}`);
    } catch (e) {
      await db.query("rollback");
      throw e;
    }
  } finally {
    await db.end();
  }
}

main().catch((e) => { console.error("FAILED:", e instanceof Error ? e.message : e); process.exitCode = 1; });
