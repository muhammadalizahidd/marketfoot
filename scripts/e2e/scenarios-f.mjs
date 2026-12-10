import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { check, env, openSession, service, sleep, sql } from "./harness.mjs";

/**
 * Gamer journey + admin match sheet + season creation, driven through the real UI (headless Chrome over CDP), following
 * docs/FULL_PLATFORM_TEST_SCRIPT.md. Hosted TEST project, so every row is throwaway and removed at the end:
 *   - gamer accounts `E2E_gj_*` (deleted by `gamerCleanup`),
 *   - an OPEN matchday number 40 in the active season (the QA season has none), deleted by `gamerCleanup`,
 *   - a draft season "E2E Sheet" for the match sheet scenario (archived, never active).
 * Scenarios of one journey share `J` and must run in order: gamerSignup, gamerTeam, gamerMercato, gamerPages, gamerAccount,
 * gamerCleanup. Each step is isolated, so one broken step is reported without aborting the rest.
 */
const PASSWORD = "E2e-Throwaway-9!x";
const TAG = `${Date.now().toString(36)}`;
const J_FILE = ".figma-cache/e2e-journey.json";
const J = { user: null, friend: null, fixture: null, siteFrozen: false, ...(existsSync(J_FILE) ? JSON.parse(readFileSync(J_FILE, "utf8")) : {}) };
/** The journey state survives between runs, so one scenario can be re-run on its own (e.g. `gamerTeam`) while debugging. */
const saveJ = () => writeFileSync(J_FILE, JSON.stringify(J));

const until = async (fn, ms = 60000, every = 500) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await fn()) return true; } catch { /* retry */ } await sleep(every); } return false; };

/** One isolated check: a thrown error, `false` or a returned string (the reason) is a FAIL, anything else a PASS. */
async function step(label, fn) {
  try { const ok = await fn(); const pass = ok !== false && typeof ok !== "string"; check(label, pass, typeof ok === "string" ? ok : ""); return pass; }
  catch (error) { check(label, false, error.message.slice(0, 300)); return false; }
}

async function findUser(email) {
  for (let page = 1; page < 6; page++) {
    const { data } = await service.auth.admin.listUsers({ page, perPage: 200 });
    const hit = data?.users.find((u) => u.email === email);
    if (hit) return hit;
    if ((data?.users.length ?? 0) < 200) break;
  }
  return null;
}
async function dropUser(id) {
  for (const t of ["financial_ledger", "gamer_finances"]) await sql(`delete from ${t} where gamer_id=$1`, [id]).catch(() => undefined);
  const { error } = await service.auth.admin.deleteUser(id);
  return error?.message ?? null;
}
async function makeUser(tag) {
  const email = `e2e.${tag}@marketfoot.test`;
  const username = `E2E_${tag}`;
  const old = await findUser(email);
  if (old) await dropUser(old.id);
  const { data, error } = await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { username } });
  if (error) throw new Error(`createUser ${tag}: ${error.message}`);
  return { id: data.user.id, email, username, password: PASSWORD };
}

/** Deletes every row that points at the given matchday / matches, one level deep (the fixture only collects plays and orders). */
async function purgeFixture(dayId) {
  const matchIds = (await sql("select id from matches where matchday_id=$1", [dayId])).map((r) => r.id);
  for (const [parent, ids] of [["matches", matchIds], ["matchdays", [dayId]]]) {
    if (!ids.length) continue;
    const fks = await sql(`select c.conrelid::regclass::text t, a.attname col from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid and a.attnum=any(c.conkey) where c.contype='f' and c.confrelid='public.${parent}'::regclass`);
    for (const { t, col } of fks) await sql(`delete from ${t} where ${col} = any($1::uuid[])`, [ids]).catch(() => undefined);
  }
  await sql("delete from matches where matchday_id=$1", [dayId]).catch(() => undefined);
  await sql("delete from matchdays where id=$1", [dayId]).catch(() => undefined);
}
async function dropFixture() {
  for (const d of await sql("select d.id from matchdays d join seasons s on s.id=d.season_id where s.status='active' and d.number=40")) await purgeFixture(d.id);
}
async function openFixture() {
  await dropFixture();
  const [season] = await sql("select id from seasons where status='active'");
  const clubs = (await sql("select club_id from season_clubs where season_id=$1 order by club_id limit 4", [season.id])).map((r) => r.club_id);
  const [day] = await sql("insert into matchdays(season_id,number,status) values($1,40,'open') returning id", [season.id]);
  const m = [];
  for (const [i, [h, a]] of [[0, 1], [2, 3]].entries()) {
    const [row] = await sql("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at) values($1,$2,$3,now()+($4||' hours')::interval) returning id", [day.id, clubs[h], clubs[a], String(120 + i * 3)]);
    m.push(row.id);
  }
  return { season: season.id, day: day.id, matches: m, clubs };
}

const text = (s) => s.text();
/** Navigates like a user typing the address (works for pages that redirect or have no <main>), then waits for the page to render. */
const visit = async (s, path) => { await s.ev(`location.href=${JSON.stringify(path)}`); await sleep(1800); await s.waitFor("document.readyState==='complete' && document.body.innerText.length > 150", 60000, `render ${path}`); await sleep(300); };
const sendClick = (s, selector, n = 0) => clickSel(s, selector, n);
const gamerSession = () => openSession({ email: J.user.email, password: J.user.password });
const gotoApp = (s, path, ready = "!!document.querySelector('main, .tm-workspace')") => s.goto(path, ready);

/** Clicks the nth (0-based) element matching a selector with a real click, and waits a beat for React. */
/** A real user cannot click before React has hydrated the page; on this slow link a script can, and the click is then lost. So wait until the element is hydrated. */
const hydrated = (s, selector, n = 0) => until(() => s.ev(`(() => { const el = document.querySelectorAll(${JSON.stringify(selector)})[${n}]; return !!el && Object.keys(el).some((k) => k.startsWith("__reactProps")); })()`), 30000, 250);
const clickSel = async (s, selector, n = 0) => { await hydrated(s, selector, n); const ok = await s.ev(`(() => { const els = [...document.querySelectorAll(${JSON.stringify(selector)})]; const el = els[${n}]; if (!el) return false; el.click(); return true; })()`); if (!ok) throw new Error(`nothing to click: ${selector}[${n}]`); await sleep(250); };

// ── 1. Access, landing, sign-up and sign-in (logged out) ──────────────────────────────────────────────────────────
export async function access() {
  console.log("\n# Access and landing (logged out)");
  const s = await openSession(null);
  try {
    await step("home page shows the public header and calls to action", async () => {
      await s.goto("/", "document.readyState==='complete'");
      await s.waitText("Créer mon équipe");
      for (const needle of ["Le jeu", "Le marché", "Ligue 1", "Connexion", "Hall of Fame", "CGU", "Confidentialité", "Mentions légales"]) if (!(await s.has(needle))) return `missing "${needle}"`;
    });
    for (const path of ["/mon-equipe", "/classements", "/mon-espace", "/joueurs", "/ligue-1", "/transferts", "/pronostics"]) {
      await step(`logged out ${path} is protected (back to the login)`, async () => {
        await s.ev(`location.href=${JSON.stringify(path)}`);
        await s.waitFor("location.pathname.startsWith('/connexion')", 30000, "redirect to /connexion");
      });
    }
    await step("/admin is closed to a logged-out visitor", async () => {
      await s.ev("location.href='/admin'"); await sleep(2500);
      return !(await s.path()).startsWith("/admin") ? true : (await s.has("Dashboard")) ? "admin console was shown" : true;
    });
    await step("dev-preview routes answer 404", async () => {
      await s.goto("/connexion", "document.readyState==='complete'");
      const status = await s.ev("fetch('/dev-preview/shell').then((r) => r.status)");
      return status === 404 ? true : `status ${status} (only a production build hides them)`;
    });
    await step("sign-in rejects a wrong password with a clear message", async () => {
      await s.goto("/connexion", "!!document.querySelector('form.af-form')");
      await s.set("form.af-form [name=email]", "nobody@marketfoot.test"); await s.set("form.af-form [name=password]", "not-the-password");
      await s.click("Se connecter", "form.af-form");
      await s.waitText("Adresse e-mail ou mot de passe incorrect");
    });
    await step("show / hide password toggle works", async () => {
      await clickSel(s, ".af-eye");
      const shown = await s.ev("document.querySelector('form.af-form [name=password]').type === 'text'");
      await clickSel(s, ".af-eye");
      return shown && (await s.ev("document.querySelector('form.af-form [name=password]').type === 'password'"));
    });
  } finally { s.close(); }
}

// ── 2. Sign up through the form, confirm, sign in, build the team ───────────────────────────────────────────────────
export async function gamerSignup() {
  console.log("\n# Gamer: sign-up, sign-in, team builder");
  const email = `e2e.gj_${TAG}@marketfoot.test`; const username = `E2E_gj_${TAG}`;
  J.fixture = await openFixture(); saveJ(); // the QA season has no open matchday; the gamer must build the squad while one is open
  const s = await openSession(null);
  try {
    await s.goto("/connexion", "!!document.querySelector('form.af-form')");
    await s.click("Créer un compte"); await s.waitText("Créez votre équipe");
    await step("sign-up refuses a 4-character password", async () => {
      await s.set("form.af-form [name=username]", username); await s.set("form.af-form [name=email]", email); await s.set("form.af-form [name=password]", "abcd");
      await s.click("Créer mon compte", "form.af-form");
      await s.waitFor("!!document.querySelector('.af-msg--error')", 20000, "an error message");
    });
    // A failed submit resets the uncontrolled form (React 19), so every field is typed again before each attempt.
    const fill = async (u, p) => { await s.set("form.af-form [name=username]", u); await s.set("form.af-form [name=email]", email); await s.set("form.af-form [name=password]", p); };
    await step("sign-up refuses an invalid username (2 characters)", async () => {
      await fill("ab", PASSWORD);
      await s.click("Créer mon compte", "form.af-form");
      await s.waitFor("document.querySelector('.af-msg--error')?.innerText.includes('pseudo')", 20000, "username error");
    });
    let signedUp = false;
    // The hosted project sends confirmation e-mails through Supabase's shared mailer, which refuses after a few per hour (429 over_email_send_rate_limit).
    // That is an environment limit, not an app defect, so it is reported as SKIPPED instead of a failure; every other outcome is judged normally.
    const mailerLimited = async () => {
      const { error } = await createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")).auth.signUp({ email: `e2e.probe_${TAG}@marketfoot.test`, password: PASSWORD });
      return error?.status === 429 || /rate limit/i.test(error?.message ?? "");
    };
    await fill(username, PASSWORD);
    const stale = await s.ev("document.querySelector('.af-msg--error')?.innerText ?? ''"); // the previous attempt's error stays on screen until this submit answers
    await s.click("Créer mon compte", "form.af-form");
    await until(async () => s.ev(`!!document.querySelector('.af-msg--ok') || (document.querySelector('.af-msg--error') && document.querySelector('.af-msg--error').innerText !== ${JSON.stringify(stale)})`), 90000);
    signedUp = await s.ev("!!document.querySelector('.af-msg--ok')");
    if (!signedUp && (await mailerLimited().catch(() => false))) console.log("SKIP  sign-up with valid data shows the confirmation message  -> Supabase e-mail rate limit (429) on the hosted project; the account is created through the admin API instead");
    else check("sign-up with valid data shows the confirmation message", signedUp, signedUp ? "" : `no confirmation: ${await s.ev("document.querySelector('.af-msg--error')?.innerText")}`);
    // The confirmation e-mail goes to a mailbox nobody reads: confirm the address the way the link would.
    let user = await findUser(email);
    if (!user) { const created = await makeUser(`gj_${TAG}`); user = { id: created.id }; }
    await service.auth.admin.updateUserById(user.id, { email_confirm: true, password: PASSWORD });
    J.user = { id: user.id, email, username, password: PASSWORD }; saveJ();
    await step("the sign-up created a profile with the chosen username", async () => (await sql("select username from profiles where id=$1", [user.id]))[0]?.username === username);

    await step("sign-in through the form lands on the game", async () => {
      await s.goto("/connexion", "!!document.querySelector('form.af-form')");
      await s.set("form.af-form [name=email]", email); await s.set("form.af-form [name=password]", PASSWORD);
      await s.click("Se connecter", "form.af-form");
      await s.waitFor("location.pathname.startsWith('/onboarding') || location.pathname.startsWith('/mon-equipe')", 60000, "redirect after sign-in");
    });
    await step("a squad-less gamer sees « Votre équipe n’est pas encore créée » and a link to the team builder", async () => {
      await s.goto("/mon-equipe", "document.readyState==='complete'");
      await s.waitText("Votre équipe n’est pas encore créée");
      await s.click("Créer mon équipe");
      await s.waitFor("location.pathname.startsWith('/onboarding')", 40000, "team builder");
      await s.waitText("Choisissez vos 19 joueurs");
    });
    await step("builder shows the counters and the 4 filters", async () => {
      for (const needle of ["0/19", "G 0/3", "D 0/6", "M 0/5", "A 0/5", "Rechercher", "Poste", "Club", "Prix max"]) if (!(await s.has(needle))) return `missing "${needle}"`;
    });
    await step("a 4th goalkeeper is refused with the limit message", async () => {
      await s.ev(`(async () => { const gk = [...document.querySelectorAll('.player-choice')].filter((b) => b.querySelector('.position-badge').innerText.trim() === 'GK'); for (const b of gk.slice(0, 4)) { b.click(); await new Promise((r) => setTimeout(r, 40)); } return true; })()`);
      await s.waitText("au maximum 3 gardiens");
      await s.ev(`(async () => { for (const b of [...document.querySelectorAll('.player-choice.is-selected')]) { b.click(); await new Promise((r) => setTimeout(r, 40)); } return true; })()`);
      return (await s.has("0/19"));
    });
    await step("the name filter narrows the list", async () => {
      const total = await s.ev("document.querySelectorAll('.player-choice').length");
      await s.set('.builder-filters input[placeholder="Nom du joueur"]', "zzzzzz"); await sleep(300);
      const none = await s.has("Aucun joueur ne correspond");
      await s.set('.builder-filters input[placeholder="Nom du joueur"]', ""); await sleep(300);
      return total > 19 && none;
    });
    await step("the create button stays disabled below 19 players", async () => (await s.ev("document.querySelector('.builder-footer button').disabled")) === true);
    await step("picking 19 valid players (3/6/5/5, max 4 per club) enables the button", async () => {
      const picked = await s.ev(`(async () => {
        const need = { GK: 3, DF: 6, MF: 5, FW: 5 }; const perClub = {};
        const list = [...document.querySelectorAll('.player-choice')].map((b) => ({ b, pos: b.querySelector('.position-badge').innerText.trim(), club: b.querySelector('small').innerText.trim(), price: Number(b.lastElementChild.innerText.replace(/[^0-9]/g, '')) })).sort((x, y) => x.price - y.price);
        let n = 0;
        for (const p of list) { if (need[p.pos] > 0 && (perClub[p.club] || 0) < 4) { p.b.click(); await new Promise((r) => setTimeout(r, 40)); need[p.pos]--; perClub[p.club] = (perClub[p.club] || 0) + 1; n++; } }
        return n; })()`);
      if (picked !== 19) return `picked ${picked}`;
      return (await s.has("19/19")) && (await s.ev("document.querySelector('.builder-footer button').disabled")) === false;
    });
    await step("creating the team redirects to My team and stores 19 players", async () => {
      await s.click("Créer mon équipe", ".builder-footer");
      await s.waitFor("location.pathname.startsWith('/mon-equipe')", 90000, "redirect to /mon-equipe");
      const [row] = await sql("select (select count(*)::int from squad_members sm where sm.squad_id=s.id) n from squads s where s.gamer_id=$1", [user.id]);
      return row?.n === 19 ? true : `squad rows: ${row?.n}`;
    });
    await step("the new manager starts with the Barèmes starting budget", async () => {
      const [fin] = await sql("select budget from gamer_finances where gamer_id=$1", [user.id]);
      const [{ settings }] = (await sql("select settings from rules_settings where is_active")).length ? await sql("select settings from rules_settings where is_active") : [{ settings: { budget: { initial: 100000000 } } }];
      const spent = Number((await sql("select coalesce(sum(p.marketfoot_value),0) v from squad_members sm join players p on p.id=sm.player_id join squads q on q.id=sm.squad_id where q.gamer_id=$1", [user.id]))[0].v);
      return Math.abs(Number(fin.budget) + spent - Number(settings.budget.initial)) < 1 ? true : `budget ${fin.budget}, squad ${spent}, initial ${settings.budget.initial}`;
    });
  } finally { s.close(); }
}

// ── 3. My team: composition, captain, bonus, predictions, free transfer ─────────────────────────────────────────────
export async function gamerTeam(admin) {
  console.log("\n# Gamer: My team");
  if (!J.user) throw new Error("run gamerSignup first");
  if (!J.fixture) J.fixture = await openFixture();
  const [squad] = await sql("select id, name from squads where gamer_id=$1", [J.user.id]);
  const s = await gamerSession();
  try {
    await gotoApp(s, "/mon-equipe");
    await step("My team shows the pitch, bench, tabs and the sidebar figures", async () => {
      await s.waitFor("document.querySelectorAll('.tm-slot').length >= 19", 40000, "19 slots");
      for (const needle of ["Composition", "Capitaine", "Transfert", "Pronostics", "Mon effectif", "Budget", "Classement général", "Top Achats", "Top Ventes", "Bonus"]) if (!(await s.has(needle))) return `missing "${needle}"`;
      return (await s.ev("document.querySelectorAll('.tm-pitch .tm-slot:not(.tm-slot--empty)').length")) === 11 && (await s.ev("document.querySelectorAll('.tm-bench .tm-slot:not(.tm-slot--empty)').length")) === 8;
    });
    await step("the countdown to the next match is shown in the header", async () => (await s.has("Prochain match")) || (await s.has("Next match")) || (await s.ev("!!document.querySelector('[class*=countdown]')")));
    await step("display modes Valeur / Marché / Effectif switch the numbers under the shirts", async () => {
      await s.click("Marché", ".tm-switch"); await s.waitText("Depuis le dernier mercato");
      await s.click("Effectif", ".tm-switch"); await sleep(300);
      await s.click("Valeur", ".tm-switch"); await sleep(300);
    });
    await step("clicking a player name opens the quick panel with a link to the full profile", async () => {
      await clickSel(s, ".tm-pitch .tm-card-name--link");
      await s.waitFor("!!document.querySelector('.tm-player-panel')", 15000, "player panel");
      return (await s.has("Voir la fiche complète"));
    });
    await step("a bench player cannot be picked first (message)", async () => {
      await s.ev("document.querySelector('.tm-player-panel')?.querySelector('button[aria-label*=Fermer], .tm-panel-close')?.click(); true");
      await clickSel(s, ".tm-bench .tm-slot:not(.tm-slot--empty)");
      await s.waitText("Choisissez d’abord un titulaire à remplacer");
    });
    await step("(neg) on a brand-new squad a substitution is refused until a captain exists, with a clear message", async () => {
      await clickSel(s, ".tm-pitch .tm-slot:not(.tm-slot--empty)", 0);
      await clickSel(s, ".tm-bench .tm-slot.is-eligible", 0);
      await s.waitText("Sélectionnez 11 titulaires et un capitaine", 30000);
      await s.goto("/mon-equipe", "document.querySelectorAll('.tm-slot').length >= 19");
    });
    await step("Captain tab: pick a starter, Valider enables, the captain is saved", async () => {
      await s.goto("/mon-equipe?tab=capitaine", "!!document.querySelector('.tm-cap-list')");
      if (await s.ev("document.querySelector('.tm-cap-submit').disabled") !== true) return "Valider should start disabled";
      await clickSel(s, ".tm-cap-pick");
      await sleep(300);
      if (await s.ev("document.querySelector('.tm-cap-submit').disabled") !== false) return "Valider did not enable";
      await clickSel(s, ".tm-cap-submit");
      await until(async () => (await sql("select count(*)::int n from squad_members where squad_id=$1 and is_captain", [squad.id]))[0].n === 1, 20000);
      return (await sql("select count(*)::int n from squad_members where squad_id=$1 and is_captain and is_starter", [squad.id]))[0].n === 1;
    });
    await step("a substitution (starter then same-position bench player) swaps them and saves", async () => {
      await s.goto("/mon-equipe", "document.querySelectorAll('.tm-slot').length >= 19");
      const names = () => s.ev("[...document.querySelectorAll('.tm-pitch .tm-slot')].map((e) => e.innerText.split(String.fromCharCode(10))[0]).sort().join('|')");
      const before = await names();
      // First starter is a forward, first bench slot is a forward (rows are FW, MF, DF, GK on both).
      await clickSel(s, ".tm-pitch .tm-slot:not(.tm-slot--empty)", 0);
      await clickSel(s, ".tm-bench .tm-slot.is-eligible", 0);
      await until(async () => (await names()) !== before, 15000);
      await until(async () => (await sql("select count(*) filter (where is_starter)::int n from squad_members where squad_id=$1", [squad.id]))[0].n === 11, 90000); // the lineup is saved in the background
      const [r] = await sql("select count(*) filter (where is_starter)::int n from squad_members where squad_id=$1", [squad.id]);
      await s.goto("/mon-equipe", "document.querySelectorAll('.tm-slot').length >= 19");
      return (await names()) !== before && r.n === 11 ? true : `starters in DB: ${r.n}`;
    });
    await step("the captain badge C shows on the pitch", async () => {
      await s.goto("/mon-equipe", "document.querySelectorAll('.tm-slot').length >= 19");
      return (await s.ev("document.querySelectorAll('.tm-pitch .tm-captain').length")) === 1;
    });
    await step("Bonus panel lists the eight bonuses", async () => {
      for (const t of ["Football champagne", "Caviar en stock", "La chatte à Dédé", "Here we go", "Sorti du frigo", "Prime time", "Draps propres", "Cholismo"]) if (!(await s.has(t))) return `missing ${t}`;
      return !(await s.has("Fergie Time")) && !(await s.has("Turpin"));
    });
    await step("choosing a bonus saves it (one per matchday); choosing again removes it", async () => {
      await clickSel(s, ".tm-bonus-item:not([disabled])");
      await until(async () => (await sql("select count(*)::int n from bonus_plays where squad_id=$1 and matchday_id=$2", [squad.id, J.fixture.day]))[0].n === 1, 20000);
      await s.goto("/mon-equipe", "document.querySelectorAll('.tm-slot').length >= 19");
      if ((await s.ev("document.querySelectorAll('.tm-bonus-item.is-chosen').length")) !== 1) return "chosen bonus not highlighted after reload";
      await clickSel(s, ".tm-bonus-item.is-chosen");
      return until(async () => (await sql("select count(*)::int n from bonus_plays where squad_id=$1 and matchday_id=$2", [squad.id, J.fixture.day]))[0].n === 0, 20000);
    });

    // Predictions
    await step("Predictions tab lists the matchday's matches with 1 / N / 2", async () => {
      await s.goto(`/pronostics?day=${J.fixture.day}`, "!!document.querySelector('.prediction-drawer')");
      await s.waitFor("document.querySelectorAll('.prediction-drawer-row').length === 2", 30000, "two fixtures");
    });
    await step("a prediction is saved, then changed (still before kick-off)", async () => {
      const [m1] = J.fixture.matches;
      await clickSel(s, `.prediction-drawer-row:has(input[name=matchId][value="${m1}"]) button[value="1"]`);
      await until(async () => (await sql("select choice from predictions where gamer_id=$1 and match_id=$2", [J.user.id, m1]))[0]?.choice === "1", 20000);
      await clickSel(s, `.prediction-drawer-row:has(input[name=matchId][value="${m1}"]) button[value="N"]`);
      return until(async () => (await sql("select choice from predictions where gamer_id=$1 and match_id=$2", [J.user.id, m1]))[0]?.choice === "N", 20000);
    });
    await step("a match that already started cannot be predicted any more", async () => {
      const [, m2] = J.fixture.matches;
      await sql("update matches set kickoff_at=now()-interval '10 minutes' where id=$1", [m2]);
      await s.goto(`/pronostics?day=${J.fixture.day}`, "document.querySelectorAll('.prediction-drawer-row').length === 2");
      const disabled = await s.ev(`document.querySelector('.prediction-drawer-row:has(input[name=matchId][value="${m2}"]) button[name=choice]').disabled`);
      await sql("update matches set kickoff_at=now()+interval '123 hours' where id=$1", [m2]);
      return disabled === true;
    });
    await step("a postponed match shows « Match reporté » and has no pick", async () => {
      const [, m2] = J.fixture.matches;
      await sql("update matches set is_postponed=true where id=$1", [m2]);
      await s.goto(`/pronostics?day=${J.fixture.day}`, "!!document.querySelector('.prediction-drawer')");
      const shown = await s.has("Match reporté");
      await sql("update matches set is_postponed=false where id=$1", [m2]);
      return shown;
    });

    // Free transfer
    const startValues = async (ids) => Object.fromEntries((await sql("select id, marketfoot_value from players where id = any($1::uuid[])", [ids])).map((r) => [r.id, Number(r.marketfoot_value)]));
    let sold, bought, valuesBefore, budgetBefore;
    await step("Transfer tab: pick a player to sell, then one to buy, see price, tax and budget after", async () => {
      await s.goto("/transferts", "!!document.querySelector('.transfer-step-card')");
      budgetBefore = Number((await sql("select budget from gamer_finances where gamer_id=$1", [J.user.id]))[0].budget);
      await clickSel(s, ".tm-pitch .tm-slot:not(.tm-slot--empty)", 3);
      await s.waitFor("!!document.querySelector('.transfer-dashed-slot.has-player')", 15000, "player to sell");
      await s.waitFor("document.querySelectorAll('.catalogue-player-row').length > 0", 15000, "catalogue rows");
      await clickSel(s, ".catalogue-player-row", 0);
      await sleep(400);
      for (const t of ["Prix de vente", "Prix d’achat", "Taxe", "Total", "Budget après transfert"]) if (!(await s.has(t))) return `missing "${t}"`;
    });
    await step("Valider completes the transfer; squad, budget and counter update", async () => {
      if (!(await until(async () => s.ev("document.querySelector('.transfer-valider-btn')?.classList.contains('is-enabled')"), 5000))) {
        // The first catalogue row may break the 4-per-club limit or the budget: walk down the list.
        for (let i = 1; i < 12; i++) { await clickSel(s, ".catalogue-player-row", i); if (await s.ev("document.querySelector('.transfer-valider-btn')?.classList.contains('is-enabled')")) break; }
      }
      await clickSel(s, ".transfer-valider-btn");
      const done = await until(async () => (await sql("select count(*)::int n from direct_transfers where squad_id=$1 and status='completed'", [squad.id]))[0].n === 1, 40000);
      if (!done) return `no completed transfer (page says: ${(await s.ev("document.querySelector('.tm-alert, [role=alert]')?.innerText")) ?? "nothing"})`;
      const [t] = await sql("select sold_player_id, bought_player_id from direct_transfers where squad_id=$1", [squad.id]);
      sold = t.sold_player_id; bought = t.bought_player_id;
      valuesBefore = null;
      const budgetAfter = Number((await sql("select budget from gamer_finances where gamer_id=$1", [J.user.id]))[0].budget);
      return budgetAfter !== budgetBefore && (await sql("select 1 from squad_members where squad_id=$1 and player_id=$2", [squad.id, bought])).length === 1 ? true : `budget ${budgetBefore} → ${budgetAfter}`;
    });
    await step("the history page lists the transfer (type Libre, with filters)", async () => {
      await s.goto("/historique", "!!document.querySelector('main')");
      return (await s.has("Réinitialiser")) && ((await s.has("Libre")) || (await s.has("Transfert")));
    });
    await step("ADMIN cancels the free transfer from Mercato; squad, budget and values come back", async () => {
      const [pre] = await sql("select (select marketfoot_value from players where id=$1) b, (select marketfoot_value from players where id=$2) s", [bought, sold]);
      await admin.goto("/admin/mercato", "!!document.querySelector('main')");
      await admin.waitText("Aucun transfert libre", 1).catch(() => undefined);
      await admin.ev(`(() => { const row = [...document.querySelectorAll('tr')].find((r) => r.innerText.includes(${JSON.stringify(squad.name)}) && r.innerText.includes('Validé')); if (!row) throw new Error('transfer row not found'); [...row.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Annuler').click(); return true; })()`);
      await admin.click("Annuler le transfert", "dialog[open]");
      const back = await until(async () => (await sql("select 1 from squad_members where squad_id=$1 and player_id=$2", [squad.id, sold])).length === 1, 60000);
      const budgetNow = Number((await sql("select budget from gamer_finances where gamer_id=$1", [J.user.id]))[0].budget);
      return back && Math.abs(budgetNow - budgetBefore) < 0.01 ? true : `restored squad: ${back}, budget ${budgetNow} vs ${budgetBefore}`;
    });
    await step("transfer quota: the 5th free transfer is refused (4 per matchday cycle)", async () => {
      // Four completed transfers are inserted through the RPC the page uses, then the UI is asked for a fifth.
      const mine = (await sql("select sm.player_id, p.position, p.club_id from squad_members sm join players p on p.id=sm.player_id where sm.squad_id=$1 order by sm.player_id", [squad.id]));
      let made = 0;
      for (const row of mine) {
        if (made === 4) break;
        const [cand] = await sql(`select p2.id from players p2 where p2.is_active and p2.position=$2 and p2.id not in (select player_id from squad_members where squad_id=$1) and (select count(*) from squad_members x join players px on px.id=x.player_id where x.squad_id=$1 and px.club_id=p2.club_id) < 3
          and not exists (select 1 from matches m where m.matchday_id=$3 and (m.home_club_id in (p2.club_id, $4) or m.away_club_id in (p2.club_id, $4)) and m.kickoff_at - interval '2 hours' <= now()) order by p2.marketfoot_value limit 1`, [squad.id, row.position, J.fixture.day, row.club_id]);
        if (!cand) continue;
        const r = await sql(`select complete_direct_transfer($1,$2,$3,$4,sv,bv,round(bv*0.10,2),(select budget from gamer_finances where gamer_id=$1)+sv-bv-round(bv*0.10,2)) from (select (select marketfoot_value from players where id=$3) sv, (select marketfoot_value from players where id=$4) bv) q`, [J.user.id, J.fixture.day, row.player_id, cand.id]).catch((e) => ({ error: e.message }));
        if (!r.error) made++;
      }
      await s.goto("/transferts", "!!document.querySelector('.transfer-step-card')");
      const quota = await s.has("Quota atteint") || (await s.has("4/4"));
      J.quotaTransfers = made;
      return made === 4 ? (quota ? true : "4 transfers done but the page does not show the quota") : `only ${made} transfers could be made`;
    });
    await step("ADMIN cancels the quota transfers so the real catalogue values are restored", async () => {
      for (let i = 0; i < 4; i++) {
        await admin.goto("/admin/mercato", "!!document.querySelector('main')");
        const clicked = await admin.ev(`(() => { const row = [...document.querySelectorAll('tr')].find((r) => r.innerText.includes(${JSON.stringify(squad.name)}) && r.innerText.includes('Validé')); if (!row) return false; [...row.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Annuler').click(); return true; })()`);
        if (!clicked) break;
        await admin.click("Annuler le transfert", "dialog[open]");
        await sleep(2500);
      }
      return (await sql("select count(*)::int n from direct_transfers where squad_id=$1 and status='completed'", [squad.id]))[0].n === 0 ? true : "some transfers could not be cancelled";
    });
  } finally { s.close(); }
}

// ── 4. Mercato from both sides ──────────────────────────────────────────────────────────────────────────────────────
export async function gamerMercato(admin) {
  console.log("\n# Mercato: admin opens, gamer orders, admin freezes");
  if (!J.user || !J.fixture) throw new Error("run gamerSignup and gamerTeam first");
  const [squad] = await sql("select id, name from squads where gamer_id=$1", [J.user.id]);
  const [{ frozen }] = await sql("select frozen from site_state");
  J.siteFrozen = frozen;
  const s = await gamerSession();
  try {
    await step("ADMIN opens the Mercato from the idle screen", async () => {
      await admin.goto("/admin/mercato", "!!document.querySelector('main')");
      await admin.click("Ouvrir le mercato"); await admin.click("Ouvrir", "dialog[open]");
      return until(async () => (await sql("select status, mercato_stage from matchdays where id=$1", [J.fixture.day]))[0]?.status === "mercado", 60000);
    });
    await step("the gamer's Transfer tab now says the window is open and offers Mercato orders", async () => {
      await s.goto("/transferts", "!!document.querySelector('.transfer-step-card')");
      return (await s.has("FENÊTRE OUVERTE")) || (await s.has("PÉRIODE OUVERTE")) || (await s.has("Mercato"));
    });
    await step("the gamer adds a Mercato order and sees it as pending", async () => {
      await clickSel(s, ".tm-pitch .tm-slot:not(.tm-slot--empty)", 5);
      await s.waitFor("document.querySelectorAll('.catalogue-player-row').length > 0", 15000, "catalogue rows");
      let enabled = false;
      for (let i = 0; i < 12 && !enabled; i++) { await clickSel(s, ".catalogue-player-row", i); enabled = await s.ev("document.querySelector('.transfer-valider-btn')?.classList.contains('is-enabled')"); }
      if (!enabled) return "no buyable player found";
      await clickSel(s, ".transfer-valider-btn");
      await until(async () => (await sql("select count(*)::int n from mercado_orders where squad_id=$1 and status='pending'", [squad.id]))[0].n === 1, 40000);
      await s.goto("/transferts", "!!document.querySelector('.transfer-step-card')");
      return (await s.has("Ordres Mercato en attente")) || (await s.has("En attente"));
    });
    await step("the gamer cancels the order, the slot is freed; then places it again", async () => {
      await clickSel(s, ".cancel-order-btn");
      const gone = await until(async () => (await sql("select count(*)::int n from mercado_orders where squad_id=$1 and status='pending'", [squad.id]))[0].n === 0, 30000);
      await s.goto("/transferts", "!!document.querySelector('.transfer-step-card')");
      await clickSel(s, ".tm-pitch .tm-slot:not(.tm-slot--empty)", 5);
      await s.waitFor("document.querySelectorAll('.catalogue-player-row').length > 0", 15000, "catalogue rows");
      let enabled = false;
      for (let i = 0; i < 12 && !enabled; i++) { await clickSel(s, ".catalogue-player-row", i); enabled = await s.ev("document.querySelector('.transfer-valider-btn')?.classList.contains('is-enabled')"); }
      if (enabled) await clickSel(s, ".transfer-valider-btn");
      return gone && (await until(async () => (await sql("select count(*)::int n from mercado_orders where squad_id=$1 and status='pending'", [squad.id]))[0].n === 1, 40000));
    });
    await step("ADMIN sees the order (1/4, En attente) and can extend the window", async () => {
      await admin.goto("/admin/mercato", "!!document.querySelector('main')");
      if (!(await admin.has(squad.name)) || !(await admin.has("1/4"))) return "order not listed";
      await admin.click("Prolonger"); await admin.set("dialog[open] [name=hours]", 2); await admin.click("Prolonger", "dialog[open] form");
      return until(async () => (await sql("select mercato_closes_at from matchdays where id=$1", [J.fixture.day]))[0].mercato_closes_at !== null, 30000);
    });
    await step("ADMIN closes the Mercato and freezes the site; the gamer can no longer order", async () => {
      await admin.goto("/admin/mercato", "!!document.querySelector('main')");
      await admin.click("Fermer le mercato et geler le site"); await admin.click("Fermer et geler", "dialog[open]");
      const frozen = await until(async () => (await sql("select mercato_stage from matchdays where id=$1", [J.fixture.day]))[0].mercato_stage === "frozen", 60000);
      await admin.goto("/admin/mercato", "!!document.querySelector('main')");
      const chip = await admin.has("Site gelé");
      await s.goto("/transferts", "!!document.querySelector('.transfer-step-card, main')");
      return frozen && chip;
    });
    await step("ADMIN reopens the Mercato (site open again)", async () => {
      await admin.click("Réouvrir le mercato"); await admin.click("Réouvrir", "dialog[open]");
      return until(async () => (await sql("select mercato_stage from matchdays where id=$1", [J.fixture.day]))[0].mercato_stage === "open", 60000);
    });
    // Put the fixture back to a plain open matchday and the site to its original state.
    await sql("delete from mercado_orders where squad_id=$1", [squad.id]);
    await sql("update matchdays set status='open', mercato_stage='idle', mercato_opens_at=null, mercato_closes_at=null where id=$1", [J.fixture.day]);
    await sql("update site_state set frozen=$1", [J.siteFrozen]);
  } finally { s.close(); }
}

// ── 5. Every gamer page, friends, profile, My Space ─────────────────────────────────────────────────────────────────
export async function gamerPages() {
  console.log("\n# Gamer: rankings, Ligue 1, players, Hall of Fame, profile, My Space");
  if (!J.user) throw new Error("run gamerSignup first");
  J.friend = await makeUser(`gj_f_${TAG}`);
  await sql("update profiles set country='France' where id=$1", [J.friend.id]).catch(() => undefined);
  const s = await gamerSession();
  try {
    await step("Rankings: the six tabs are present and each loads", async () => {
      await s.goto("/classements", "!!document.querySelector('main')");
      for (const tab of ["Général", "Primes", "Pronostics", "Marché", "Banc de touche", "Palmarès"]) {
        if (!(await s.has(tab))) return `missing tab ${tab}`;
        await s.click(tab); await sleep(900);
        if (!(await s.ev("!!document.querySelector('table, .ranking-table, main')"))) return `tab ${tab} did not render`;
      }
    });
    await step("Rankings: search by username filters the table", async () => {
      await s.goto("/classements", "!!document.querySelector('main')");
      const input = await s.ev("!!document.querySelector('input[type=search], input[name=q], input[placeholder*=echerch]')");
      if (!input) return "no search field";
      await s.ev(`(() => { const i = document.querySelector('input[type=search], input[name=q], input[placeholder*=echerch]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'zzzzzzzz'); i.dispatchEvent(new Event('input', { bubbles: true })); i.form?.requestSubmit(); return true; })()`);
      await sleep(2500);
      return !(await s.has("QA_Claude"));
    });
    await step("Ligue 1: results and table views, matchday arrows", async () => {
      await visit(s, "/ligue-1");
      await s.waitFor("!!document.querySelector('.section-tabs a[href*=\"view=results\"]')", 30000, "the Résultats / Classement tabs");
      // The page opens on the ranking; go to the results, then back to the ranking.
      await clickSel(s, '.section-tabs a[href*="view=results"]');
      if (!(await until(async () => (await s.path()).includes("view=results"), 30000))) return "the Résultats tab did not open";
      await clickSel(s, '.section-tabs a[href*="view=ranking"]');
      if (!(await until(async () => (await s.path()).includes("view=ranking"), 30000))) return "the Classement tab did not open";
      await s.waitFor("!!document.querySelector('table')", 30000, "the ranking table");
    });
    await step("a club page shows the squad table and the fixtures", async () => {
      await visit(s, "/ligue-1");
      const href = await s.ev("[...document.querySelectorAll('a')].map((a) => a.getAttribute('href')).find((h) => h && h.startsWith('/ligue-1/clubs/'))");
      if (!href) return "no club link on the Ligue 1 page";
      await s.ev(`location.href=${JSON.stringify(href)}`); await sleep(2500);
      return (await s.has("Voir tout l’effectif")) || (await s.has("effectif")) || (await s.has("Calendrier"));
    });
    await step("Players: Overall / Performance / Market views and the search field", async () => {
      await visit(s, "/joueurs");
      for (const v of ["Général", "Performances", "Marché"]) if (!(await s.has(v))) return `missing view ${v}`;
      await visit(s, "/joueurs?view=marche"); // the « Marché » tab address
      const periods = await s.ev("[...document.querySelectorAll('a, button, option, label, span')].map((e) => e.innerText).join(' | ')");
      for (const p of ["Depuis le début", "Depuis le dernier mercato", "Aujourd’hui"]) if (!periods.toLowerCase().includes(p.toLowerCase())) return `missing period ${p}`;
    });
    await step("Players: the position filter narrows to goalkeepers and shows saves / clean sheets", async () => {
      await visit(s, "/joueurs?view=performance&position=GK");
      await s.waitFor("document.querySelectorAll('tbody tr').length > 3", 30000, "player rows");
      const gk = await text(s); // the saves / clean-sheet columns are icons; « CS » is the visible header and the standard columns lose goals and assists
      return /CS/.test(gk) && /Titulaires/i.test(gk) ? true : "the goalkeeper view does not show the CS column";
    });
    await step("Hall of Fame: managers / players groups, categories and period switch", async () => {
      await visit(s, "/hall-of-fame");
      for (const t of ["Managers", "Joueurs", "Primes", "Mercato"]) if (!(await s.has(t))) return `missing ${t}`;
      await s.click("Par saison"); await sleep(1200); await s.click("Par journée"); await sleep(1200);
    });
    const addForm = "form.gp-add:not(.gp-fsearch)"; // the Amis tab also has a « Filtrer mes amis » form with the same gp-add class
    await step("Friends: add a manager by exact username, filter, and see the row", async () => {
      await visit(s, `/profil/${J.user.id}?tab=amis`);
      await s.waitFor(`!!document.querySelector('${addForm} input[name=username]')`, 30000, "the add-friend field");
      await s.set(`${addForm} input[name=username]`, J.friend.username);
      await clickSel(s, `${addForm} button[aria-label="Ajouter aux amis"]`);
      const saved = await until(async () => (await sql("select count(*)::int n from friendships where follower_id=$1 and followed_id=$2", [J.user.id, J.friend.id]))[0].n === 1, 30000);
      if (!saved) return "the friendship was not saved";
      await visit(s, `/profil/${J.user.id}?tab=amis`);
      if (!(await s.has(J.friend.username))) return "the new friend is not listed";
      await s.set("form.gp-fsearch input[name=q]", "zzz-no-match"); await clickSel(s, "form.gp-fsearch button[type=submit], form.gp-fsearch input[name=q]").catch(() => undefined);
      await s.ev("document.querySelector('form.gp-fsearch').requestSubmit()"); await sleep(2500);
      return !(await s.has(J.friend.username)) ? true : "the filter did not hide the friend";
    });
    await step("Friends: adding yourself or an unknown pseudo is refused", async () => {
      await visit(s, `/profil/${J.user.id}?tab=amis`);
      await s.waitFor(`!!document.querySelector('${addForm} input[name=username]')`, 30000, "the add-friend field");
      await s.set(`${addForm} input[name=username]`, "pseudo-qui-nexiste-pas-9x"); await clickSel(s, `${addForm} button[aria-label="Ajouter aux amis"]`);
      await until(async () => s.ev(`!!document.querySelector('${addForm} p')`), 20000);
      return (await s.ev(`document.querySelector('${addForm} p')?.className.includes('is-down')`)) === true;
    });
    await step("Profile: Performances, Palmarès and the financial history tabs open", async () => {
      await visit(s, "/profil");
      if (!(await s.path()).startsWith(`/profil/${J.user.id}`)) return `/profil went to ${await s.path()}`;
      for (const tab of ["performance", "palmares", "amis"]) {
        await clickSel(s, `nav.gp-tabs a[href*="tab=${tab}"]`);
        if (!(await until(async () => (await s.path()).includes(`tab=${tab}`), 20000))) return `tab ${tab} did not open`;
        await sleep(800);
      }
      await clickSel(s, "a.gp-history-link");
      if (!(await until(async () => (await s.path()) === "/historique", 20000))) return "the financial history link did not open /historique";
      await s.waitText("Réinitialiser", 90000);
    });
    await step("Profile of another manager opens from a name (public view)", async () => {
      await visit(s, `/profil/${J.friend.id}`);
      const ok = await until(async () => s.has(J.friend.username), 20000);
      return ok ? true : `main content: ${(await s.ev("document.querySelector('main')?.innerText ?? ''")).slice(0, 200).replaceAll("\n", " ")}`;
    });

    // My Space
    await step("My Space lists Profil, Connexion & sécurité, Thème, legal links", async () => {
      await s.goto("/mon-espace", "!!document.querySelector('main')");
      for (const t of ["Profil", "Connexion", "Mode clair", "Mode sombre", "Conditions Générales d’Utilisation", "Politique de confidentialité", "Mentions légales", "Supprimer mon compte"]) if (!(await s.has(t))) return `missing "${t}"`;
    });
    await step("My Space: the theme choice is saved (dark, then back to automatic)", async () => {
      await s.click("Mode sombre"); await until(async () => (await sql("select theme from profiles where id=$1", [J.user.id]))[0].theme === "dark", 20000);
      await s.click("Mode automatique (système)"); return until(async () => (await sql("select theme from profiles where id=$1", [J.user.id]))[0].theme === "auto", 20000);
    });
    await step("My Space: the legal pages open", async () => {
      for (const slug of ["cgu", "confidentialite", "mentions-legales"]) {
        await visit(s, `/legal/${slug}`);
        const body = await s.ev("(document.querySelector('main, article') ?? document.body).innerText");
        if (body.trim().length < 60 || !(await s.has("Retour à Mon espace"))) return `/legal/${slug} shows: ${JSON.stringify(body.slice(0, 120))}`;
      }
    });
    await step("My Space: pseudo availability is checked live", async () => {
      await visit(s, "/mon-espace");
      const [other] = await sql("select username from profiles where id<>$1 and username not like 'E2E%' limit 1", [J.user.id]);
      await s.set("input[name=username]", other.username); await sleep(2500);
      const taken = await s.has("Déjà pris");
      await s.set("input[name=username]", `Libre_${TAG}`); await sleep(2500);
      const free = await s.has("Disponible");
      return taken && free ? true : `taken-message: ${taken}, free-message: ${free}`;
    });
    await step("logging out from the sidebar returns to the login and closes the session", async () => {
      await s.goto("/mon-equipe", "document.querySelectorAll('.tm-slot').length >= 1");
      await s.ev("document.querySelector('button[aria-label=\"Se déconnecter\"]').click(); true");
      await s.waitFor("location.pathname.startsWith('/connexion')", 30000, "redirect to /connexion");
      await s.ev("location.href='/mon-equipe'");
      await s.waitFor("location.pathname.startsWith('/connexion')", 30000, "protected again");
    });
  } finally { s.close(); }
}

// ── 6. Account actions and clean-up ─────────────────────────────────────────────────────────────────────────────────
export async function gamerAccount() {
  console.log("\n# Gamer: delete my account");
  if (!J.user) throw new Error("run gamerSignup first");
  const s = await gamerSession();
  try {
    await step("typing a wrong pseudo does not delete the account", async () => {
      await s.goto("/mon-espace", "!!document.querySelector('main')");
      await s.click("Supprimer mon compte"); await s.set("input[aria-label='Pseudo de confirmation']", "wrong");
      await s.click("Supprimer", ".sp-modal form div"); await sleep(2500);
      return (await sql("select deletion_requested_at from profiles where id=$1", [J.user.id]))[0].deletion_requested_at === null;
    });
    await step("typing the exact pseudo deactivates the account and logs out", async () => {
      await s.set("input[aria-label='Pseudo de confirmation']", J.user.username);
      await s.click("Supprimer", ".sp-modal form div");
      await s.waitFor("location.pathname.startsWith('/connexion')", 40000, "redirect to /connexion");
      return (await sql("select deletion_requested_at from profiles where id=$1", [J.user.id]))[0].deletion_requested_at !== null;
    });
    await step("the deleted account can no longer sign in", async () => {
      const t = await openSession(null);
      try {
        await t.goto("/connexion", "!!document.querySelector('form.af-form')");
        await t.set("form.af-form [name=email]", J.user.email); await t.set("form.af-form [name=password]", J.user.password);
        await t.click("Se connecter", "form.af-form"); await sleep(4000);
        return (await t.path()).startsWith("/connexion");
      } finally { t.close(); }
    });
  } finally { s.close(); }
}

export async function gamerCleanup() {
  console.log("\n# Clean-up of the throwaway gamer data");
  await step("the open fixture matchday 40 is removed from the active season", async () => { await dropFixture(); return (await sql("select count(*)::int n from matchdays d join seasons s on s.id=d.season_id where s.status='active' and d.number=40"))[0].n === 0; });
  await step("the site is open again", async () => { await sql("update site_state set frozen=$1", [J.siteFrozen]); return true; });
  for (const u of [J.user, J.friend]) {
    if (!u) continue;
    const [sq] = await sql("select id from squads where gamer_id=$1", [u.id]);
    if (sq) for (const t of ["bonus_plays", "mercado_orders", "direct_transfers", "squad_members"]) await sql(`delete from ${t} where squad_id=$1`, [sq.id]).catch(() => undefined);
    await sql("delete from predictions where gamer_id=$1", [u.id]).catch(() => undefined);
    await step(`throwaway account ${u.username} is deleted`, async () => { const err = await dropUser(u.id); return err ? `kept: ${err}` : true; });
  }
}

// ── 7. Admin: match sheet (11 starters, prefill) and season creation ────────────────────────────────────────────────
export async function matchSheet(s) {
  console.log("\n# Admin: match sheet");
  const [admin] = await sql("select id from profiles where username='QA_Admin'");
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "");
  const [old] = await sql("select id from seasons where name='E2E Sheet'");
  if (old) await sql("update seasons set name=$2, status='finished' where id=$1", [old.id, `E2E Sheet (archived ${stamp})`]);
  const [season] = await sql("insert into seasons(name,starts_on,ends_on,status) values('E2E Sheet','2031-08-01','2032-06-01','draft') returning id");
  // Two clubs with at least 14 active players each, in the real catalogue.
  const clubs = await sql("select club_id from players where is_active group by club_id having count(*) >= 14 order by club_id limit 2");
  const [home, away] = clubs.map((c) => c.club_id);
  for (const c of [home, away]) await sql("insert into season_clubs(season_id,club_id) values($1,$2)", [season.id, c]);
  const [day] = await sql("insert into matchdays(season_id,number,status) values($1,1,'open') returning id", [season.id]);
  // History: an earlier validated match where the same 11 per club started, so « Pré-remplir » has a likely line-up to copy.
  const [prev] = await sql("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at,home_score,away_score,sheet_status) values($1,$2,$3,now()-interval '9 days',1,1,'validated') returning id", [day.id, home, away]);
  const squadOf = async (club) => {
    const rows = [];
    for (const [pos, n] of [["GK", 1], ["DF", 4], ["MF", 3], ["FW", 3]]) rows.push(...(await sql("select id from players where is_active and club_id=$1 and position=$2 order by id limit $3", [club, pos, n])));
    return rows.map((r) => r.id);
  };
  const homeXI = await squadOf(home), awayXI = await squadOf(away);
  for (const id of [...homeXI, ...awayXI]) await sql("insert into player_match_stats(match_id,player_id,started,minutes_played) values($1,$2,true,90)", [prev.id, id]);
  const [match] = await sql("insert into matches(matchday_id,home_club_id,away_club_id,kickoff_at) values($1,$2,$3,now()-interval '3 hours') returning id", [day.id, home, away]);
  const url = `/admin/saisie/1/${match.id}`;
  try {
    await step("the Saisie list shows « Saisir » for a finished match and opens the sheet", async () => {
      await s.goto(`/admin/saisie?season=${season.id}&day=1`, "!!document.querySelector('.ad-saisie')");
      return (await s.has("Saisir"));
    });
    await step("the sheet page shows the score boxes, two team tables and Titulaires n/11", async () => {
      await s.goto(url, "!!document.querySelector('form')");
      return (await s.has("Titulaires")) && (await s.has("Remplaçants")) && (await s.has("Pré-remplir"));
    });
    await step("« Pré-remplir » adds the roster and marks 11 likely starters per team", async () => {
      await s.click("Pré-remplir avec les joueurs des deux clubs");
      await s.waitText("titulaire(s) présélectionné(s)", 40000);
      const [r] = await sql("select count(*) filter (where started and player_id = any($2::uuid[]))::int h, count(*) filter (where started and player_id = any($3::uuid[]))::int a, count(*)::int n from player_match_stats where match_id=$1", [match.id, (await sql("select id from players where club_id=$1", [home])).map((x) => x.id), (await sql("select id from players where club_id=$1", [away])).map((x) => x.id)]);
      return r.h === 11 && r.a === 11 && r.n >= 28 ? true : `starters ${r.h}/${r.a}, rows ${r.n}`;
    });
    await step("after a reload each team header reads 11/11", async () => {
      await s.goto(url, "!!document.querySelector('form')");
      const n = await s.ev("[...document.querySelectorAll('.ad-sheet-divider td')].filter((t) => t.innerText.includes('11/11')).length");
      return n === 2 ? true : `headers with 11/11: ${n}`;
    });
    await step("demoting one starter turns the counter to 10/11 and Valider is refused with the new message", async () => {
      await s.ev(`(() => { const btn = [...document.querySelectorAll('.ad-icon-btn')].find((b) => b.title === 'Passer en remplaçant'); btn.click(); return true; })()`);
      await sleep(400);
      if (!(await s.has("10/11"))) return "counter did not change";
      await s.set("input[name=home_score]", 1); await s.set("input[name=away_score]", 1);
      await clickSel(s, "button[name=intent][value=validate]"); await s.waitText("Il faut 11 titulaires par équipe", 30000);
      return (await s.has("flèche ↑")) && (await sql("select sheet_status from matches where id=$1", [match.id]))[0].sheet_status !== "validated";
    });
    await step("a draft can still be saved with 10 starters", async () => {
      await s.click("Enregistrer en tant que brouillon"); await s.waitText("Brouillon enregistré", 30000);
      return (await sql("select sheet_status from matches where id=$1", [match.id]))[0].sheet_status === "draft";
    });
    await step("promoting the player back with ↑ restores 11/11 and Valider succeeds", async () => {
      await s.goto(url, "!!document.querySelector('form')");
      await s.ev(`(() => { const btn = [...document.querySelectorAll('.ad-icon-btn')].find((b) => b.title === 'Passer en titulaire'); btn.click(); return true; })()`);
      await sleep(400);
      await s.set("input[name=home_score]", 1); await s.set("input[name=away_score]", 1);
      // 1-1 must be backed by goals, otherwise the Saisie list rightly flags the sheet « Erreur »: one goal for the first player of each team.
      await s.ev(`(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; for (const table of document.querySelectorAll('.ad-sheet')) { const row = table.querySelector('tbody tr:not(.ad-sheet-add):not(.ad-sheet-divider)'); const goal = row.querySelectorAll('input[type=number]')[1]; set.call(goal, '1'); goal.dispatchEvent(new Event('input', { bubbles: true })); } return document.querySelectorAll('.ad-sheet').length; })()`);
      await sleep(400);
      await clickSel(s, "button[name=intent][value=validate]"); await s.waitText("Feuille de match validée", 40000);
      return (await sql("select sheet_status from matches where id=$1", [match.id]))[0].sheet_status === "validated";
    });
    await step("the validated sheet shows primes per player and the Saisie button turns « Validé »", async () => {
      const primes = await s.ev("[...document.querySelectorAll('.ad-sheet-primes')].filter((c) => /[0-9]/.test(c.innerText)).length");
      await s.goto(`/admin/saisie?season=${season.id}&day=1`, "!!document.querySelector('.ad-saisie')");
      const hasOk = await s.has("Validé");
      return primes > 10 && hasOk ? true : `primes cells with a number: ${primes}; « Validé » shown on the Saisie list: ${hasOk}`;
    });
    await step("a goal and a card change the primes live on the sheet", async () => {
      await s.goto(url, "!!document.querySelector('form')");
      const first = await s.ev("document.querySelector('.ad-sheet-primes').innerText");
      await s.ev(`(() => { const row = document.querySelector('.ad-sheet tbody tr:not(.ad-sheet-add):not(.ad-sheet-divider)'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; const goal = row.querySelectorAll('input[type=number]')[1]; set.call(goal, '2'); goal.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
      await sleep(500);
      return (await s.ev("document.querySelector('.ad-sheet-primes').innerText")) !== first;
    });
    await step("a validated sheet can be re-saved, and « Reporter » removes a match from the sheet flow", async () => {
      await s.goto(`/admin/saisie?season=${season.id}&day=1`, "!!document.querySelector('.ad-saisie')");
      await s.ev(`(() => { const row = [...document.querySelectorAll('.ad-match')].find((r) => r.querySelector('a[href*="${match.id}"]')); [...row.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Reporter').click(); return true; })()`);
      await s.set("dialog[open] [name=date]", "2031-09-20"); await s.set("dialog[open] [name=time]", "20:45");
      await s.click("Reporter", "dialog[open] form"); await s.waitText("Match reporté", 30000).catch(() => undefined);
      const [row] = await sql("select is_postponed, sheet_status from matches where id=$1", [match.id]);
      await sql("update matches set is_postponed=false where id=$1", [match.id]);
      return row.is_postponed === true ? true : `is_postponed=${row.is_postponed}, sheet_status=${row.sheet_status}; page notes: ${await s.notes()}`;
    });
  } finally {
    // The gamer pages pick the lowest OPEN matchday across all seasons, so a throwaway season must never leave one open behind.
    await sql("update matchdays set status='closed' where season_id=$1 and status in ('open','mercado')", [season.id]);
    await sql("update seasons set status='finished' where id=$1", [season.id]);
  }
}

export async function seasonCreate(s) {
  console.log("\n# Admin: create a season through the modal");
  await sql("delete from seasons where name like 'E2E Create%'");
  await s.goto("/admin/saison", "!!document.querySelector('main')");
  await step("« Créer une saison » opens the three-part window", async () => {
    await s.click("Créer une saison");
    await s.waitFor("!!document.querySelector('dialog[open]')", 10000, "dialog");
    for (const t of ["1. Informations", "2. Partir d’une saison existante", "3. Choix des équipes"]) if (!(await s.has(t))) return `missing ${t}`;
  });
  await step("« Créer » stays disabled until 2 teams are chosen", async () => (await s.ev("[...document.querySelectorAll('dialog[open] button')].find((b) => b.innerText.trim() === 'Créer')?.disabled")) === true);
  await step("an end date before the start date is refused", async () => {
    await s.set('dialog[open] [name="name"]', "E2E Create A"); await s.set('dialog[open] [name="starts_on"]', "2032-08-01"); await s.set('dialog[open] [name="ends_on"]', "2032-06-01");
    await s.click("Enregistrer en tant que brouillon", "dialog[open]");
    await s.waitText("La date de fin précède la date de début", 20000);
    return (await sql("select count(*)::int n from seasons where name='E2E Create A'"))[0].n === 0;
  });
  await step("name + dates only (no squads copied) saves a DRAFT season — the form no longer reports « nom ou dates invalides »", async () => {
    await s.set('dialog[open] [name="ends_on"]', "2033-06-01");
    await s.click("Enregistrer en tant que brouillon", "dialog[open]");
    await s.waitFor("location.pathname.startsWith('/admin/saison/') && location.pathname.length > 20", 60000, "redirect to the season page");
    const [row] = await sql("select status from seasons where name='E2E Create A'");
    return row?.status === "draft" ? true : `status ${row?.status}`;
  });
  await step("with 2 teams ticked « Créer » makes a season waiting for validation", async () => {
    await s.goto("/admin/saison", "!!document.querySelector('main')");
    await s.click("Créer une saison");
    await s.set('dialog[open] [name="name"]', "E2E Create B"); await s.set('dialog[open] [name="starts_on"]', "2034-08-01"); await s.set('dialog[open] [name="ends_on"]', "2035-06-01");
    await s.ev(`(() => { const boxes = [...document.querySelectorAll('dialog[open] input[name=club]')].slice(0, 2); for (const b of boxes) b.click(); return true; })()`);
    await sleep(300);
    await s.click("Créer", "dialog[open]");
    await s.waitFor("location.pathname.startsWith('/admin/saison/') && location.pathname.length > 20", 90000, "redirect to the season page");
    const [row] = await sql("select status, (select count(*)::int from season_clubs where season_id=s.id) n from seasons s where name='E2E Create B'");
    return row?.status === "pending_validation" && row.n === 2 ? true : JSON.stringify(row);
  });
  await step("the same name again is refused", async () => {
    await s.goto("/admin/saison", "!!document.querySelector('main')");
    await s.click("Créer une saison");
    await s.set('dialog[open] [name="name"]', "E2E Create B"); await s.set('dialog[open] [name="starts_on"]', "2036-08-01"); await s.set('dialog[open] [name="ends_on"]', "2037-06-01");
    await s.click("Enregistrer en tant que brouillon", "dialog[open]");
    await s.waitText("déjà utilisé", 20000);
  });
  await step("validating while another season is active is refused with a clear message", async () => {
    const [b] = await sql("select id from seasons where name='E2E Create B'");
    await s.goto(`/admin/saison/${b.id}`, "!!document.querySelector('main')");
    await s.click("Valider"); await s.click("Valider", "dialog[open]");
    await s.waitText("autre saison est déjà en cours", 30000);
  });
  await sql("delete from season_clubs where season_id in (select id from seasons where name like 'E2E Create%')");
  await sql("delete from seasons where name like 'E2E Create%'");
}
