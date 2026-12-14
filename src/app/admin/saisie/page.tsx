import Link from "next/link";
import { X } from "lucide-react";

import { ActionForm, AutoSubmitForm, ConfirmAction, Modal } from "@/components/admin/client";
import { Card, PageHeader } from "@/components/admin/ui";
import { clubShortName } from "@/lib/names";
import { formatDateTime, toDateInput, toTimeInput } from "@/lib/admin/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { deleteResource } from "@/features/admin/resource-actions";
import { postponeMatch, publishMatchday, saveMatchday } from "@/features/admin/saisie-actions";
import { sheetIssues } from "@/features/admin/sheet-issues";
import { ensureRulesSettings } from "@/services/rules-settings";
import type { RulesSettings } from "@/rules/settings";
import { defaultSlot } from "@/lib/mercato-schedule";

const LIVE_WINDOW_MS = 2 * 60 * 60 * 1000;
/** Supabase returns at most 1 000 rows per request: sheet lines are read in pages of this size. */
const SHEET_PAGE = 1000;
type MatchState = "upcoming" | "live" | "finished";
const stateOf = (kickoff: string, now: number): MatchState => { const t = new Date(kickoff).getTime(); return now < t ? "upcoming" : now < t + LIVE_WINDOW_MS ? "live" : "finished"; };

export default async function SaisiePage({ searchParams }: { searchParams: Promise<{ season?: string; day?: string }> }) {
  const query = await searchParams;
  const db = createSupabaseAdminClient();
  const [{ settings }, { data: seasons }] = await Promise.all([ensureRulesSettings(), db.from("seasons").select("id,name,status,starts_on").order("starts_on", { ascending: false })]);
  const season = seasons?.find((s) => s.id === query.season) ?? seasons?.find((s) => s.status === "active") ?? seasons?.[0];
  if (!season) return <main><PageHeader title="Saisie" /><p className="ad-empty">Créez d’abord une saison.</p></main>;

  const [{ data: days }, { data: links }, { data: allClubs }] = await Promise.all([
    db.from("matchdays").select("id,number,status,mercato_opens_at,mercato_closes_at,thaw_at,mercato_stage,mercato_mode").eq("season_id", season.id).order("number"),
    db.from("season_clubs").select("club_id").eq("season_id", season.id),
    db.from("clubs").select("id,name,short_name").order("name"),
  ]);
  const dayIds = (days ?? []).map((d) => d.id);
  const { data: matches } = dayIds.length ? await db.from("matches").select("id,matchday_id,home_club_id,away_club_id,kickoff_at,home_score,away_score,is_postponed,sheet_status").in("matchday_id", dayIds).order("kickoff_at") : { data: [] };
  const now = Date.now();
  const clubName = new Map((allClubs ?? []).map((c) => [c.id, clubShortName(c.name)]));
  const dayState = (dayId?: string): "todo" | "done" | "idle" => {
    const list = (matches ?? []).filter((m) => m.matchday_id === dayId && !m.is_postponed);
    if (!list.length) return "idle";
    const states = list.map((m) => stateOf(m.kickoff_at, now));
    return states.every((s) => s === "finished") ? "todo" : states.some((s) => s !== "upcoming") ? "done" : "idle";
  };
  const byNumber = new Map((days ?? []).map((d) => [d.number, d]));
  const firstOpen = [...(days ?? [])].find((d) => dayState(d.id) !== "todo" && (matches ?? []).some((m) => m.matchday_id === d.id));
  const number = Math.min(40, Math.max(1, Number(query.day) || firstOpen?.number || (days ?? []).at(-1)?.number || 1));
  const day = byNumber.get(number);
  const dayMatches = (matches ?? []).filter((m) => m.matchday_id === day?.id);
  // "Erreur" (client, 6 Dec): a slip in a saved sheet, from inattention or something forgotten (see sheetIssues).
  // Only the displayed matchday's sheets, read in ordered pages: one request for the whole season went past the
  // 1 000-row API limit and dropped lines at random, flagging valid sheets (J13 Troyes-Lyon, 11 Dec).
  const sheetMatches = dayMatches.filter((m) => m.sheet_status !== "none" && m.home_score !== null && m.away_score !== null);
  const sheetRows = [];
  for (let from = 0; sheetMatches.length; from += SHEET_PAGE) {
    const { data, error } = await db.from("player_match_stats").select("id,match_id,started,minutes_played,goals,assists,own_goals,penalties_scored,yellow_cards,red_cards,saves,players(club_id,position)")
      .in("match_id", sheetMatches.map((m) => m.id)).order("id").range(from, from + SHEET_PAGE - 1);
    if (error) throw new Error("Les feuilles de match ne peuvent pas être chargées.");
    sheetRows.push(...(data ?? []));
    if ((data ?? []).length < SHEET_PAGE) break;
  }
  const sheetError = new Map<string, string[]>();
  for (const m of sheetMatches) {
    const rows = sheetRows.filter((r) => r.match_id === m.id).flatMap((r) => {
      const player = Array.isArray(r.players) ? r.players[0] : r.players;
      return player ? [{ clubId: player.club_id, position: player.position, started: r.started, minutes: r.minutes_played, goals: r.goals, assists: r.assists, ownGoals: r.own_goals, penaltiesScored: r.penalties_scored, yellowCards: r.yellow_cards, redCards: r.red_cards, saves: r.saves }] : [];
    });
    const issues = sheetIssues({ homeClubId: m.home_club_id, awayClubId: m.away_club_id, homeScore: Number(m.home_score), awayScore: Number(m.away_score), homeName: clubName.get(m.home_club_id) ?? "Domicile", awayName: clubName.get(m.away_club_id) ?? "Extérieur" }, rows);
    if (issues.length) sheetError.set(m.id, issues);
  }
  const clubIds = new Set((links ?? []).map((l) => l.club_id));
  const clubs = (allClubs ?? []).filter((c) => !clubIds.size || clubIds.has(c.id));
  const rowCount = Math.max(dayMatches.length, Math.floor(clubs.length / 2) || 9);
  // The "Déroulé" window is the Mercato BEFORE this matchday: its default days count from the previous matchday's last kickoff.
  const previousDay = byNumber.get(number - 1);
  const previousLastKickoff = (matches ?? []).filter((m) => m.matchday_id === previousDay?.id && !m.is_postponed).at(-1)?.kickoff_at ?? null;
  const schedule = (settings as RulesSettings).schedule;
  const dflt = (stored: string | null, key: "mercatoOpen" | "mercatoClose" | "thaw") => stored ? { date: toDateInput(stored), time: toTimeInput(stored) } : previousLastKickoff ? defaultSlot(previousLastKickoff, schedule, key) : { date: "", time: schedule[key].time };
  const allStarted = dayMatches.some((m) => !m.is_postponed) && dayMatches.every((m) => m.is_postponed || new Date(m.kickoff_at).getTime() <= now);
  const open = dflt(day?.mercato_opens_at ?? null, "mercatoOpen");
  const close = dflt(day?.mercato_closes_at ?? null, "mercatoClose");
  const thaw = dflt(day?.thaw_at ?? null, "thaw");
  const hrefDay = (n: number) => `/admin/saisie?season=${season.id}&day=${n}`;
  // The window on this screen is the Mercato BEFORE this matchday: once the matchday has left draft it is running or over.
  const windowPast = Boolean(day && day.status !== "draft");
  const publishLabel = !day || day.status === "draft" ? (number > 1 ? "Publier sans mercato" : "Publier") : day.status === "open" ? "Clôturer et régler" : day.status === "closed" ? "Publier (règlement)" : day.status === "settled" ? "Publiée" : day.status === "mercado" ? "Mercato en cours" : "Publier";
  const publishable = !day ? false : day.status === "draft" || day.status === "closed" || (day.status === "open" && allStarted);
  const clubOptions = <>{[...clubs].sort((a, b) => clubShortName(a.name).localeCompare(clubShortName(b.name), "fr")).map((c) => <option key={c.id} value={c.id}>{clubShortName(c.name)}</option>)}</>;

  return (
    <main>
      <PageHeader title={<>Saisie <span className="ad-muted" style={{ fontSize: 15, fontWeight: 400 }}>{season.name}{day ? ` · J${number}` : ""}</span></>}
        actions={<>
          {(seasons?.length ?? 0) > 1 && <AutoSubmitForm className="ad-inline-form"><select className="ad-select" name="season" defaultValue={season.id} aria-label="Saison" style={{ minWidth: 200 }}>{seasons!.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select><noscript><button className="ad-btn ad-btn--ghost" style={{ marginLeft: 8 }} type="submit">Afficher</button></noscript></AutoSubmitForm>}
          {/* Review, book and roll back the earnings of closed matchdays (client asked what this button is for, 29 Nov). */}
          <Link className="ad-btn ad-btn--ghost" href="/admin/saisie/publication" title="Relire, comptabiliser ou annuler les gains des journées clôturées">Règlements des journées</Link>
        </>} />

      <div className="ad-saisie">
        <Card title="Journées" flush>
          <div className="ad-days">
            {Array.from({ length: 34 }, (_, i) => i + 1).map((n) => {
              const state = dayState(byNumber.get(n)?.id);
              return <Link key={n} href={hrefDay(n)} className={`ad-day${state === "todo" ? " ad-day--past" : state === "done" ? " ad-day--done" : ""}${n === number ? " ad-day--active" : ""}`} aria-current={n === number ? "page" : undefined}>J{n}</Link>;
            })}
          </div>
        </Card>

        <Card title="Matchs" flush>
          <div className="ad-stack" style={{ gap: 10, padding: "12px 0" }}>
            {Array.from({ length: rowCount }, (_, i) => {
              const match = dayMatches[i];
              const state = match ? stateOf(match.kickoff_at, now) : "upcoming";
              const f = (name: string) => `row.${i}.${name}`;
              return (
                <div className="ad-match" key={match?.id ?? `new-${i}`}>
                  <span className="ad-match-n">{i + 1}</span>
                  <input type="hidden" form="saisie-form" name={f("id")} value={match?.id ?? ""} />
                  <input className="ad-input" form="saisie-form" type="date" name={f("date")} defaultValue={match ? toDateInput(match.kickoff_at) : ""} aria-label={`Date du match ${i + 1}`} />
                  <input className="ad-input" form="saisie-form" type="time" name={f("time")} defaultValue={match ? toTimeInput(match.kickoff_at) : ""} aria-label={`Heure du match ${i + 1}`} />
                  <select className="ad-select" form="saisie-form" name={f("home")} defaultValue={match?.home_club_id ?? ""} aria-label={`Équipe domicile ${i + 1}`}><option value="">Équipe domicile</option>{clubOptions}</select>
                  <select className="ad-select" form="saisie-form" name={f("away")} defaultValue={match?.away_club_id ?? ""} aria-label={`Équipe extérieure ${i + 1}`}><option value="">Équipe extérieure</option>{clubOptions}</select>
                  <div className="ad-match-actions">
                    {match && sheetError.has(match.id) ? <Link className="ad-btn ad-btn--sm ad-sheet-btn ad-sheet-btn--error" href={`/admin/saisie/${number}/${match.id}`} title={`À vérifier : ${sheetError.get(match.id)!.join(" ")}`}>Erreur</Link>
                      : match?.sheet_status === "validated" ? <Link className="ad-btn ad-btn--sm ad-sheet-btn ad-sheet-btn--ok" href={`/admin/saisie/${number}/${match.id}`}>Validé</Link>
                      : match && state !== "upcoming" ? <Link className="ad-btn ad-btn--sm ad-sheet-btn ad-sheet-btn--todo" href={`/admin/saisie/${number}/${match.id}`}>Saisir</Link>
                      : <span className="ad-btn ad-btn--sm ad-sheet-btn ad-sheet-btn--todo" aria-disabled="true" style={{ opacity: .35 }}>Saisir</span>}
                    {match ? (
                      <>
                        <Modal size="sm" triggerClassName="ad-btn ad-btn--sm" trigger="Reporter" title="Reporter le match">
                          <ActionForm action={postponeMatch} submitLabel="Reporter" toast>
                            <input type="hidden" name="matchId" value={match.id} />
                            <p className="ad-muted">Le match sera exclu des pronostics et du règlement. Indiquez sa nouvelle date si elle est connue.</p>
                            <div className="ad-form-row"><label className="ad-field"><span>Nouvelle date</span><input className="ad-input" type="date" name="date" /></label><label className="ad-field"><span>Heure</span><input className="ad-input" type="time" name="time" /></label></div>
                          </ActionForm>
                        </Modal>
                        <ConfirmAction action={deleteResource} fields={{ resource: "matches", id: match.id, confirmation: "delete" }} label={<X size={14} aria-label="Supprimer le match" />} message="Supprimer ce match ? Impossible s’il a une feuille de match." confirmLabel="Supprimer" />
                      </>
                    ) : <span className="ad-btn ad-btn--sm" aria-disabled="true" style={{ opacity: .35 }}>Reporter</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card title="Déroulé" flush>
          <div className="ad-side-form">
            <label className="ad-field"><span>Gel avant le coup d’envoi</span><input className="ad-input" value={`${(settings as RulesSettings).freeze.hoursBeforeKickoff} h`} disabled aria-label="Gel avant le coup d’envoi" /></label>
            {number === 1 ? <p className="ad-muted" style={{ fontSize: 12 }}>Pas de mercato avant la première journée : publiez-la directement.</p> : <fieldset disabled={windowPast} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: "contents" }}>
            <label className="ad-field"><span>Mercato avant J{number} — mode</span><select className="ad-select" form="saisie-form" name="mercato_mode" defaultValue={day?.mercato_mode ?? ""}><option value="">Par défaut ({schedule.mode === "manual" ? "manuel" : "automatique"})</option><option value="auto">Automatique</option><option value="manual">Manuel</option></select></label>
            {([["mercato_open", "Ouverture du mercato", open], ["mercato_close", "Fermeture du mercato", close], ["thaw", "Transferts directs", thaw]] as const).map(([name, label, value]) => (
              <div key={name} className="ad-field"><span>{label}</span>
                <input className="ad-input" form="saisie-form" type="date" name={`${name}_date`} defaultValue={value.date} aria-label={`${label} — date`} />
                <input className="ad-input" form="saisie-form" type="time" name={`${name}_time`} defaultValue={value.time} aria-label={`${label} — heure`} />
              </div>
            ))}
            <p className="ad-muted" style={{ fontSize: 12 }}>{day?.status === "mercado"
              ? "Ce mercato est en cours : ses horaires se changent depuis l’écran Mercato (Prolonger / Réouvrir)."
              : windowPast
              ? `Ce mercato (avant J${number}) est passé : ses horaires ne se modifient plus. Le prochain mercato se règle sur J${number + 1}.`
              : `Mercato avant J${number}, après le règlement de J${number - 1}.${day?.mercato_opens_at ? ` Ouverture prévue le ${formatDateTime(day.mercato_opens_at)}.` : ""}`}</p>
            </fieldset>}
          </div>
        </Card>
      </div>

      <div className="ad-form-actions" style={{ marginTop: 20, alignItems: "center" }}>
        <ActionForm id="saisie-form" action={saveMatchday} className="ad-inline-form" submitLabel="Enregistrer" submitClassName="ad-btn ad-btn--outline">
          <input type="hidden" name="seasonId" value={season.id} />
          <input type="hidden" name="number" value={number} />
        </ActionForm>
        {day ? <ConfirmAction action={publishMatchday} fields={{ matchdayId: day.id }} small={false} variant="primary" disabled={!publishable} label={publishLabel}
          message={day.status === "draft" ? (number > 1 ? `Publier la journée ${number} sans mercato ? Les transferts directs ouvrent tout de suite. Normalement, le mercato avant la journée s’ouvre depuis l’écran Mercato (ou automatiquement).` : `Publier la journée ${number} ? Les managers pourront composer leur équipe.`) : day.status === "open" ? `Clôturer la journée ${number} et préparer son règlement ? Les équipes sont figées pour le règlement ; vous le relirez avant de le comptabiliser.` : `Préparer le règlement de la journée ${number} ? Vous le relirez avant de le comptabiliser.`} confirmLabel="Publier" />
          : <span className="ad-btn" aria-disabled="true" style={{ opacity: .45 }}>Publier</span>}
      </div>
    </main>
  );
}
