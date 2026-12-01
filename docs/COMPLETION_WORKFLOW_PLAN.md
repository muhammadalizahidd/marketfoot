# Multi-agent workflow plan to finish MarketFoot

Date: 2026-12-01. The work list is `PRD_COMPLETION_PLAN.md`, and the IDs below (A1, B2, R3, L6 …) refer to it.
This file says **how** the work is split between agents, how each screen is held to the Figma design, and where a human has to approve. Nothing here has been run yet.

---

## 1. Ground rules

1. **One workflow run per phase.** Each run has fewer than about 10 agents. After each run, the main session merges the work, applies the migrations, runs the full test suite and shows the result to you. The next run starts only after you approve.
2. **Agents work in parallel only on files nobody else touches.** Each work item owns a list of files (§4). Items that share files run one after the other.
3. **Code agents work in git worktrees.** They don't run a dev server or touch the database. They write code, tests and *unapplied* migration files.
   This machine has 8 GB of RAM, often with less than 1.5 GB free (measured on 1 Dec). So agents run single rules test files only. `tsc`, lint and the database tests (PGlite) run once, in the main session, after the merge. A worktree reaches the main `node_modules` through a junction.
4. **Only the main session changes shared state:**
   - merging worktrees into the integration branch;
   - applying migrations to the hosted test project through the pooler (`node .figma-cache/apply.mjs`);
   - committing;
   - the single dev server on port 3100.
   This avoids two agents migrating the same database or the machine running out of memory. On 29 Nov the dev server was killed for low memory.
5. **The person who builds is not the person who checks.** Every item has an independent reviewer. Money items also get an adversarial reviewer whose job is to break the change.
6. **Agents must never:**
   - push to the remote;
   - delete rows in the hosted database;
   - print secrets (`.env.local`, `.figma-cache/*credentials*.json`);
   - change desktop CSS outside the `max-width: 1099px` blocks during responsive work;
   - edit a file outside their own list.
7. **The UI text stays in French. Code, comments and documents stay in English.**

---

## 2. "Exact Figma design": how each screen is held to the frame

### 2.1 Where the values come from, in order of authority

1. **Later client feedback wins over Figma**, where the client said so:
   - radius 8, side padding 8, ink `#090909` (28 Nov);
   - Effectif = owners;
   - top 5 + me ± 2 in the sidebar;
   - Figma barèmes (29 Nov).
   These are in the `client-feedback-*` notes and must not be "corrected" back to Figma.
2. **The live Figma file**, read through the figwright plugin. The file key is `U4ePGYsS5Rv13Z28qFaRG0`.
   - Before every UI run, you open the file in Figma with the Figwright plugin running. The main session then checks `ping` (today it reports `plugin: null`, so the plugin is not connected).
   - Agents read measurements, colours, fonts and spacing with `get_design_context` on the frame node, and layout with each frame's auto-layout.
   - `token_map`, `component_map` and `icon_map` tie the design to existing tokens and components, so agents reuse them instead of adding new ones.
   - Real images (crests, shirts, trophies) come from `save_image_fills`.
   - Animation: `get_motion_context`.
3. **The PNG exports in `UI/`** when the plugin is not connected. The 2x files are divided by 2. `.figma-cache/screens-metadata.xml` gives node positions. An agent using this fallback must say so in its report.

### 2.2 The check loop for every changed screen

1. The main session serves the integration branch on port 3100.
2. The **Visual verifier** agent:
   - takes the screen at 1440 px width and 2x scale: `.figma-cache/shot.sh` for fixtures, and `authshot.mjs` with the QA or QA-admin login for real pages;
   - for responsive items, also takes 393 px (`.figma-cache/mshots.sh`);
   - crops the reference and the screenshot side by side (`.figma-cache/crop.js`);
   - lists every difference with a measurement: element, Figma value, value in the app, file and selector.
   Content differences (names, numbers) are not defects; structure, spacing, size, colour, font and icons are.
3. The **Fixer** agent fixes the list. Then the verifier takes the screenshots again. There are at most 3 rounds; anything left goes into the run report instead of being hidden.
4. **Pass:** every value measured on the frame matches to within 1 px (or is the same token), with no layout differences.
   For desktop pages that the change was not supposed to touch, the pixel comparison against the baseline must show 0 difference.
5. **Screens with no frame** (B7, B9, the admin at 393 / 768 px, the countdown position): the verifier only checks that existing tokens and components are reused. The item is flagged "**show the client**".

A small tool is still to be added in run 0: `.figma-cache/pixdiff.mjs`. It compares two PNGs and returns the share of pixels that differ and a heat-map image, for the zero-difference check.

---

## 3. Agent roles

| Role | Where it runs | Input | Returns (schema) |
|---|---|---|---|
| **Implementer** | worktree | Item row from the plan, its file list, frame names or nodes, test commands | `{item, filesChanged[], migrationFile?, testsAdded[], typecheck, rulesTests, dbTests, openQuestions[]}` |
| **Code reviewer** | read-only on the worktree diff | The diff and the PRD section | `{item, verdict: pass\|fix, problems[{file, line, problem, failure}]}` |
| **Money breaker** (A items only) | read-only | The diff, the rules module, the SQL | `{item, broken: bool, scenario, expected, actual}`. It defaults to "broken" when unsure, and the main session decides. |
| **Visual verifier** | main tree, dev server on 3100 | Screen route, frame, login | `{screen, source: figma\|png, diffs[{element, figma, app, selector}], diffPct?}` |
| **Fixer** | main tree, files of its own lane only | The verifier's diffs | `{screen, fixed[], notFixed[{diff, reason}]}` |
| **Admin walker** (C5) | main tree, QA admin login | The list of admin actions | `{action, ok, error?, screenshot}` per action |
| **Completeness critic** | read-only | PRD + code | Items that are missing or wrong, in the same format as `PRD_GAP_ANALYSIS.md` |

---

## 4. Runs

Migration numbers are reserved ahead so parallel agents never pick the same one: **036** A1, **037** A4 + A7 (`rule_num`), **038** A3, **039** A6, **040** A8, **041** A5, **042** B8 / B9, **043** B11, **044** L6, **045+** the blocked items.

### Run 0: preparation (main session only, no workflow)
- R1: commit the `responsive` work in reviewable commits.
- Baseline tests: `tsc`, lint, `test:rules`, `test:database`.
- Baseline screenshots of every desktop page at 1500 px.
- Add `pixdiff.mjs`.
- Create the integration branch `completion` from `main`.
- You send the decisions list (D, §7 of the plan) to the client.
- You open the Figma file with the Figwright plugin.

### Run 1: money correctness (A1, A4 + A7, A3), about 9 agents
| Lane | Owns | Agents |
|---|---|---|
| A1 | `src/rules/settlement.ts`, `src/services/settlements/*`, migration 036, settlement tests | implementer → code reviewer + money breaker |
| A4 + A7 | transfer RPCs, `rules_settings` keys, `mercado-execution-service.ts`, admin Barèmes Général, migration 037 | implementer → code reviewer + money breaker |
| A3 | snapshot insert in `admin_transition_matchday`, My Team message, migration 038 | implementer → code reviewer + money breaker |

Shape: `pipeline(lanes, implement, review)`; the two reviewers run in parallel inside the stage. Afterwards, the main session merges A1 first, then A4 + A7, then A3. It applies 036–038 and runs the database tests. The new Barèmes Général fields go through §2.2 against `UI/Admin/Baremes - General.png`.

### Run 2: rankings and honours (A6, A8, then A5), about 8 agents
- A6 (ranking SQL) and A8 (Hall of Fame SQL and repository) run in parallel, each followed by a reviewer.
- A5 starts in the same run only after A1 is merged. It runs as a second `pipeline` call after the main session confirms. Implementer, then reviewer and money breaker.
- Visual check: Hall of Fame and Classements must not change (desktop difference 0).

### Run 3a: gamer-facing gaps, code (about 10 agents)
| Lane | Items | Owns | Frames |
|---|---|---|---|
| Shell | B1, C4 | `(app)/layout.tsx`, `components/layout/*` | `Top Menu.png`, Figma header and sidebar |
| Ligue 1 | B2, C11 match links | `(app)/ligue-1/**`, `components/club/*` | `Ligue 1 - Results page.jpg`, Figma match frame |
| Players | B12, C12, C11 player links | `features/players/*`, `players.css` | `Player Table - 1…4@2x.png`, `UI/Player/*` |
| Profile | B11, C9, C10 | `features/profile/*`, `mon-espace/*`, `profile*.css` | Figma Amis / My Page / My Settings |
| Team | B14, C8 | `components/team/*`, `features/transfers/*`, `features/squad/*` | `Help captain.png`, `Help transferts.png`, `Hover player no transfert.png` |

Shape: `pipeline(lanes, implement (worktree), review)`. Then the main session merges.

### Run 3b: gamer-facing gaps, visual (about 10 agents)
`pipeline(screens, verify, fix, verify, fix, verify)` on the merged tree. Fixers only edit their own lane's files. Exit: each screen passes §2.2 or appears in the report with the differences that remain.

### Run 4: admin (C5, B8, B9, B7), about 8 agents
- **The admin walker** goes through every admin action on the QA season: Saisie, publish, rollback, Mercato opening → closing → update, manager ban / reset / delete on throwaway accounts, Barèmes save, the trophy upload, and season creation. It works through the UI only, never with SQL. The run repeats until two passes in a row find nothing new. Each broken action becomes a fix item.
- B8 and B9 run in worktrees (implementer → reviewer). B7 is player-facing: it gets its own lane, because the history table belongs to the Profile lane, which is finished after run 3.
- Visual check against `UI/Admin/*`.

### Run 5: responsive finish (R2, R3, R4), about 10 agents
- `pipeline(screens, verify@393, fix, verify@393)`. The screens: Ligue 1 results, club, player ×2, manager profile ×3, Hall of Fame, My Settings, then all admin screens.
- R3 runs the same loop at 768 px. There is no frame, so it follows standard practice and the result is shown to the client.
- R4: one agent runs the desktop pixel comparison of every page against the run 0 baseline. Any difference above 0 stops the merge.

### Run 6: launch, code part (L5, L6, L9), about 6 agents
- L6: the terms checkbox at sign-up and the "Signaler" action on public profiles (migration 044, a reports table plus an admin list). There is no frame, so they use the existing auth and profile components.
- L5: the clean-up scripts, written but **not run**. You run them.
- L9: the lint clean-up.
- **L1–L4, L7 and L8 need your accounts and the client's data**, so they stay as a manual checklist the main session walks with you. They are not agent work.

### Run 7: blocked items, when the answers arrive
A2, B4, B5, B13, B15 and C1 use the same run 1 template (implementer → reviewer + money breaker → visual). Their migrations start at 045.

### Run 8: final audit, about 6 agents
- Five **completeness critics**, one per PRD slice: onboarding and squad; transfers and Mercato; earnings and settlement; rankings, honours and social; admin. Each re-audits the PRD against the code.
- One **visual sweep** agent takes every screen at 1440 and 393 px against its frame.
- The result rewrites `PRD_GAP_ANALYSIS.md`. Any new finding goes back into a run 3-style fix run.

---

## 5. Example script (run 3a)

This is a starting point. It is passed inline to the Workflow tool, with `args` = the lanes array from §4.

```js
export const meta = {
  name: 'marketfoot-run3a-gamer-gaps',
  description: 'Implement gamer-facing gaps in isolated worktrees, then review each lane',
  phases: [{ title: 'Implement' }, { title: 'Review' }],
}
const RESULT = { type: 'object', required: ['item', 'filesChanged', 'typecheck', 'rulesTests', 'openQuestions'], properties: {
  item: { type: 'string' }, filesChanged: { type: 'array', items: { type: 'string' } }, migrationFile: { type: 'string' },
  testsAdded: { type: 'array', items: { type: 'string' } }, typecheck: { type: 'string' }, rulesTests: { type: 'string' },
  figmaSource: { type: 'string', enum: ['figma', 'png'] }, openQuestions: { type: 'array', items: { type: 'string' } } } }
const VERDICT = { type: 'object', required: ['verdict', 'problems'], properties: {
  verdict: { type: 'string', enum: ['pass', 'fix'] }, problems: { type: 'array', items: { type: 'object', properties: {
  file: { type: 'string' }, line: { type: 'number' }, problem: { type: 'string' }, failure: { type: 'string' } } } } } }

const results = await pipeline(args,
  lane => agent(
    `Implement ${lane.items.join(', ')} from docs/PRD_COMPLETION_PLAN.md (read those rows). ` +
    `You may edit ONLY: ${lane.owns.join(', ')}. Design reference: ${lane.frames.join(', ')}. ` +
    `Read values with figwright get_design_context if ping shows a connected plugin, else measure the UI/ PNGs (2x, divide by 2) and set figmaSource=png. ` +
    `Reuse existing tokens/components (globals.css: --radius 8px, --panel-pad-x 8px, --color-ink #090909). UI text in French. ` +
    `Do not start a dev server, apply migrations, touch the hosted DB or push. Run npx tsc --noEmit and npm run test:rules; report results verbatim.`,
    { label: `impl:${lane.name}`, phase: 'Implement', isolation: 'worktree', schema: RESULT }),
  (impl, lane) => agent(
    `Review the uncommitted diff for ${lane.items.join(', ')} against the PRD rows and the frames ${lane.frames.join(', ')}. ` +
    `Look for wrong behaviour, edits outside ${lane.owns.join(', ')}, desktop CSS changes, missing French copy. Implementer report: ${JSON.stringify(impl)}`,
    { label: `review:${lane.name}`, phase: 'Review', schema: VERDICT }).then(v => ({ lane: lane.name, impl, review: v })),
)
return results.filter(Boolean)
```

---

## 6. Where you have to act

| When | What |
|---|---|
| Before run 0 | Approve this plan; send the D list to the client. |
| Before every UI run | Open the Figma file with the Figwright plugin running. |
| After every run | Approve the merge and the migrations shown by the main session. |
| Run 4 | Confirm throwaway accounts may be banned, reset or deleted on the test project. |
| Run 6 | Production accounts: Vercel, Supabase, Google Cloud, Play Console. Run the clean-up scripts yourself. |
| Run 7 | The client's answers to D1, D4, D11, D13, D14, D16 and D17. |

---

## 7. Size and time

| Run | Agents | Wall time (rough) |
|---|---|---|
| 1 | ~9 | ½ day with merge and tests |
| 2 | ~8 | ½ day |
| 3a + 3b | ~20 | 1 day |
| 4 | ~8 + walker rounds | 1 day |
| 5 | ~10–20 (one per screen) | 1 day |
| 6 | ~6 + manual launch steps | 1 day + the 14-day closed test |
| 7 | ~10 | depends on the client |
| 8 | ~6 | ½ day |

That is about 75–90 agent runs in total. Each implementer is a full coding session, so this costs far more tokens than doing the work by hand in one session. In return, phases 1–5 shrink from about 30 working days to about a week of runs, plus your review time between runs. The estimates assume the Figma plugin is connected; the PNG fallback adds verifier rounds.
