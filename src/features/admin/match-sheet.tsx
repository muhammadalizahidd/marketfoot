"use client";

import { useMemo, useState } from "react";

import { Feedback, useKeepValuesAction } from "@/components/admin/client";
import { calculatePlayerMatchEffect, setRulesSettings, teamResultOf, type RulesSettings } from "@/rules";
import { formatCompactEuro } from "@/lib/admin/format";
import { saveMatchSheet } from "./saisie-actions";
import { clubShortName } from "@/lib/names";

export type SheetRow = { playerId: string; name: string; sortName?: string; position: "GK" | "DF" | "MF" | "FW"; clubId: string; started: boolean; minutes: number; goals: number; assists: number; penalties_scored: number; own_goals: number; penalties_missed: number; yellow_cards: number; red_cards: number; saves: number; stoppage_time_goals: number };
export type SheetCandidate = { id: string; name: string; lastName?: string; position: SheetRow["position"]; clubId: string };

/** Event columns with the Figma icons (public/images/admin/events). The added-time goals column left with the Fergie Time bonus (client, 6 Dec). */
const columns = [
  ["goals", "goal", "Buts"], ["assists", "assist", "Passes décisives"], ["penalties_scored", "penalty-scored", "Pénaltys marqués (en plus des buts)"], ["own_goals", "own-goal", "Buts contre son camp"],
  ["penalties_missed", "penalty-missed", "Pénaltys manqués"], ["yellow_cards", "yellow", "Cartons jaunes"], ["red_cards", "red", "Cartons rouges"], ["saves", "saves", "Arrêts"],
] as const;
function headIcon(icon: string, label: string) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="ad-event-ico" src={`/images/admin/events/${icon}.png`} alt={label} title={label} width={22} height={22} />;
}
/** Alphabetical by surname (client, 9 Dec), not by the "F." initial. */
const byName = (x: { name: string; sortName?: string }, y: { name: string; sortName?: string }) => (x.sortName ?? x.name).localeCompare(y.sortName ?? y.name, "fr", { sensitivity: "base" });
const limits: Record<string, number> = { yellow_cards: 2, red_cards: 1 };
const posLetter = { GK: "G", DF: "D", MF: "M", FW: "A" } as const;
const order = ["GK", "DF", "MF", "FW"];

/** Full match sheet (UI/Admin "Saisie feuille de match"): score, both squads, live primes, draft / validate. */
export function MatchSheet({ matchId, settings, home, away, initialHome, initialAway, rows: initialRows, candidates, locked, status }: {
  matchId: string; settings: RulesSettings; home: { id: string; name: string }; away: { id: string; name: string };
  initialHome: number | null; initialAway: number | null; rows: SheetRow[]; candidates: SheetCandidate[]; locked: boolean; status: string;
}) {
  setRulesSettings(settings);
  const { state, onSubmit, pending } = useKeepValuesAction(saveMatchSheet);
  const [homeScore, setHomeScore] = useState(initialHome ?? 0);
  const [awayScore, setAwayScore] = useState(initialAway ?? 0);
  const [rows, setRows] = useState<SheetRow[]>(() => [...initialRows].sort((a, b) => Number(b.started) - Number(a.started) || order.indexOf(a.position) - order.indexOf(b.position) || byName(a, b)));
  const [removed, setRemoved] = useState<string[]>([]);
  const [query, setQuery] = useState("");

  const update = (playerId: string, patch: Partial<SheetRow>) => setRows((current) => current.map((row) => (row.playerId === playerId ? { ...row, ...patch } : row)));
  const primes = (row: SheetRow) => {
    try {
      const isHome = row.clubId === home.id;
      const conceded = isHome ? awayScore : homeScore;
      // Same function as the settlement: weighted by minutes, team result included (client, 29 Nov).
      return calculatePlayerMatchEffect(row.position, { started: row.started, minutesPlayed: row.minutes, goals: row.goals, assists: row.assists, ownGoals: row.own_goals, yellowCards: row.yellow_cards, redCards: row.red_cards, penaltiesScored: row.penalties_scored, penaltiesMissed: row.penalties_missed, penaltiesSaved: 0, saves: row.saves, goalsConceded: conceded }, teamResultOf(isHome, isHome ? homeScore : awayScore, conceded));
    } catch { return null; }
  };
  const taken = new Set(rows.map((row) => row.playerId));
  const matches = useMemo(() => candidates.filter((c) => !taken.has(c.id) && c.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8), [candidates, query, rows]); // eslint-disable-line react-hooks/exhaustive-deps

  const [adding, setAdding] = useState<string | null>(null);
  const addPlayer = (c: SheetCandidate) => { setRows((current) => [...current, { playerId: c.id, name: c.name, sortName: c.lastName, position: c.position, clubId: c.clubId, started: false, minutes: 0, goals: 0, assists: 0, penalties_scored: 0, own_goals: 0, penalties_missed: 0, yellow_cards: 0, red_cards: 0, saves: 0, stoppage_time_goals: 0 }]); setRemoved((current) => current.filter((id) => id !== c.id)); setQuery(""); setAdding(null); };
  const byLine = (x: SheetRow, y: SheetRow) => order.indexOf(x.position) - order.indexOf(y.position) || byName(x, y);

  /** One team: Titulaires then Remplaçants (Figma "Saisie feuille de match"). The section sets `started`; the row arrow moves a player across. */
  const table = (club: { id: string; name: string }) => {
    const list = rows.filter((row) => row.clubId === club.id);
    const adds = matches.filter((c) => c.clubId === club.id);
    const span = columns.length + 5;
    const line = (row: SheetRow) => {
      const value = primes(row);
      return (
        <tr key={row.playerId}>
          <td><span className={`ad-pos ad-pos--${row.position}`}>{posLetter[row.position]}</span></td>
          <td className="ad-sheet-name" title={row.name}>{row.name}<input type="hidden" name={`s.${row.playerId}.started`} value={row.started ? "true" : "false"} /></td>
          <td><input type="number" min={0} max={130} name={`s.${row.playerId}.minutes`} value={row.minutes} disabled={locked} onChange={(event) => update(row.playerId, { minutes: Number(event.target.value) || 0 })} aria-label={`${row.name} minutes`} /></td>
          {columns.map(([key, , label]) => (
            <td key={key}><input type="number" min={0} max={limits[key]} name={`s.${row.playerId}.${key}`} value={row[key]} disabled={locked} onChange={(event) => update(row.playerId, { [key]: Math.min(limits[key] ?? 999, Math.max(0, Number(event.target.value) || 0)) } as Partial<SheetRow>)} aria-label={`${row.name} ${label}`} /></td>
          ))}
          <td className="ad-sheet-primes">{value === null ? "—" : formatCompactEuro(value)}</td>
          <td className="ad-sheet-row-actions">{!locked && <>
            <button type="button" className="ad-icon-btn" title={row.started ? "Passer en remplaçant" : "Passer en titulaire"} aria-label={`${row.name} : ${row.started ? "passer en remplaçant" : "passer en titulaire"}`} onClick={() => update(row.playerId, { started: !row.started, minutes: !row.started && row.minutes === 0 ? 90 : row.minutes })}>{row.started ? "↓" : "↑"}</button>
            <button type="button" className="ad-icon-btn" aria-label={`Retirer ${row.name}`} title="Retirer de la feuille" onClick={() => { setRows((current) => current.filter((r) => r.playerId !== row.playerId)); setRemoved((current) => [...current, row.playerId]); }}>×</button>
          </>}</td>
        </tr>
      );
    };
    const starters = list.filter((row) => row.started).sort(byLine);
    const bench = list.filter((row) => !row.started).sort(byLine);
    return (
      <div className="ad-card ad-sheet-card" key={club.id}>
        <div className="ad-table-scroll">
          <table className="ad-table ad-sheet">
            <thead><tr><th>Poste</th><th>Nom</th><th>Min.</th>{columns.map(([key, icon, label]) => <th key={key}>{headIcon(icon, label)}</th>)}<th>Primes</th><th /></tr></thead>
            <tbody>
              {!locked && (
                <tr className="ad-sheet-add"><td colSpan={span}>
                  {adding === club.id ? (
                    <div className="ad-sheet-add-box">
                      <input className="ad-input ad-input--search" autoFocus placeholder={`Ajouter un joueur (${clubShortName(club.name)})`} value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") { setAdding(null); setQuery(""); } }} aria-label={`Ajouter un joueur à ${club.name}`} />
                      {query.trim() && <div className="ad-menu-list" style={{ position: "static", boxShadow: "none" }}>{adds.length ? adds.map((c) => <button type="button" key={c.id} onClick={() => addPlayer(c)}><span>{c.name}</span><em>+</em></button>) : <p className="ad-muted" style={{ padding: 8 }}>Aucun joueur trouvé.</p>}</div>}
                    </div>
                  ) : <button type="button" className="ad-sheet-add-btn" onClick={() => { setAdding(club.id); setQuery(""); }}>Ajouter un joueur <span aria-hidden="true">+</span></button>}
                </td></tr>
              )}
              <tr className="ad-sheet-divider"><td colSpan={span}>Titulaires <b style={{ color: starters.length === 11 ? undefined : "var(--ad-danger, #c0392b)" }}>{starters.length}/11</b>{starters.length !== 11 && " — passez les joueurs de « Remplaçants » en titulaires avec la flèche ↑"}</td></tr>
              {starters.map(line)}
              <tr className="ad-sheet-divider"><td colSpan={span}>Remplaçants</td></tr>
              {bench.map(line)}
              {!list.length && <tr><td colSpan={span} className="ad-empty">Aucun joueur. Ajoutez-les ou pré-remplissez la feuille.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <form onSubmit={onSubmit} className="ad-stack">
      <input type="hidden" name="matchId" value={matchId} />
      {removed.map((id) => <input key={id} type="hidden" name="remove" value={id} />)}
      <div className="ad-card">
        <div className="ad-score" aria-label="Score">
          <span>{clubShortName(home.name)}</span>
          <input type="number" min={0} max={30} name="home_score" value={homeScore} disabled={locked} onChange={(event) => setHomeScore(Number(event.target.value) || 0)} aria-label={`Buts ${home.name}`} />
          <input type="number" min={0} max={30} name="away_score" value={awayScore} disabled={locked} onChange={(event) => setAwayScore(Number(event.target.value) || 0)} aria-label={`Buts ${away.name}`} />
          <span>{clubShortName(away.name)}</span>
        </div>
      </div>
      <div className="ad-grid-2">{table(home)}{table(away)}</div>
      <Feedback state={state} />
      {locked ? <p className="ad-note ad-note--warn">Cette journée est réglée : annulez le règlement (correction historique) pour modifier la feuille.</p> : (
        <div className="ad-form-actions">
          <span className="ad-muted" style={{ alignSelf: "center" }}>Statut : {status === "validated" ? "validée" : status === "draft" ? "brouillon" : "non saisie"}</span>
          <button type="submit" name="intent" value="draft" className="ad-btn ad-btn--ghost" disabled={pending}>Enregistrer en tant que brouillon</button>
          <button type="submit" name="intent" value="validate" className="ad-btn" disabled={pending}>{pending ? "Enregistrement…" : "Valider"}</button>
        </div>
      )}
    </form>
  );
}
