import Link from "next/link";
import { clubShortName } from "@/lib/names";
import { getJerseyImage } from "@/lib/jersey-map";
import type { Standing } from "@/rules/league";

export type RankingSort = "pos" | "team" | "pts" | "j" | "g" | "n" | "p" | "gf" | "ga" | "diff" | "form";
export const rankingSorts: RankingSort[] = ["pos", "team", "pts", "j", "g", "n", "p", "gf", "ga", "diff", "form"];

/** Figma "Ligue 1 - Ranking": every header is a sort link ("Pos. ›"); the active one sits on a white pill. */
const columns: [RankingSort, string, string][] = [
  ["pos", "Pos.", "Position"], ["team", "Equipe", "Équipe"], ["pts", "Pts", "Points"], ["j", "J.", "Joués"], ["g", "G.", "Gagnés"],
  ["n", "N.", "Nuls"], ["p", "P.", "Perdus"], ["gf", "p.", "Buts pour"], ["ga", "c.", "Buts contre"], ["diff", "+/-", "Différence de buts"], ["form", "Forme", "Forme"],
];

const formScore = (form: string[]) => form.reduce((sum, r) => sum + (r === "V" ? 3 : r === "N" ? 1 : 0), 0);
const value = (row: Standing, rank: number, key: RankingSort): number | string => {
  switch (key) {
    case "pos": return rank;
    case "team": return clubShortName(row.name);
    case "pts": return row.points;
    case "j": return row.played;
    case "g": return row.won;
    case "n": return row.drawn;
    case "p": return row.lost;
    case "gf": return row.goalsFor;
    case "ga": return row.goalsAgainst;
    case "diff": return row.goalsFor - row.goalsAgainst;
    case "form": return formScore(row.form);
  }
};
/** Natural first direction: position and name ascending, every count descending. */
export const defaultDir = (key: RankingSort) => (key === "pos" || key === "team" ? "asc" : "desc");

export function RankingTable({ standings, previousRanks, sort, dir, sortHref }: {
  standings: Standing[]; previousRanks: Map<string, number> | null; sort: RankingSort; dir: "asc" | "desc"; sortHref: (sort: RankingSort, dir: "asc" | "desc") => string;
}) {
  const ranked = standings.map((row, i) => ({ row, rank: i + 1 }));
  const rows = sort === "pos" && dir === "asc" ? ranked : [...ranked].sort((a, b) => {
    const x = value(a.row, a.rank, sort), y = value(b.row, b.rank, sort);
    const cmp = typeof x === "string" ? x.localeCompare(String(y), "fr") : x - (y as number);
    return (dir === "asc" ? cmp : -cmp) || a.rank - b.rank;
  });
  return <div className="l1-table">
    <table>
      <thead><tr>{columns.map(([key, label, title]) => {
        const active = sort === key; const next = active ? (dir === "asc" ? "desc" : "asc") : defaultDir(key);
        return <th key={key} scope="col" aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}>
          <Link href={sortHref(key, next)} className={active ? `is-sorted is-${dir}` : undefined} title={`Trier par ${title.toLowerCase()}`} scroll={false}>
            {label}<svg width="6" height="8" viewBox="0 0 6 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m1 1 4 4-4 4" /></svg>
          </Link>
        </th>;
      })}</tr></thead>
      <tbody>{rows.map(({ row, rank }) => {
        const before = previousRanks?.get(row.id); const move = before === undefined ? 0 : before - rank;
        const diff = row.goalsFor - row.goalsAgainst;
        return <tr key={row.id}>
          <td><div className="l1-rank"><span className="l1-pos">{rank}</span>{move === 0
            ? <span className="l1-move is-same" aria-label="Position inchangée" />
            : <span className={`l1-move ${move > 0 ? "is-up" : "is-down"}`} aria-label={`${move > 0 ? "Gagne" : "Perd"} ${Math.abs(move)} place${Math.abs(move) > 1 ? "s" : ""}`}>{Math.abs(move)}</span>}</div></td>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <td><Link href={`/ligue-1/clubs/${row.id}`} className="l1-club" title={row.name}><img src={getJerseyImage(row.name)} alt="" width={12} height={12} /><span>{clubShortName(row.name)}</span></Link></td>
          <td><strong>{row.points}</strong></td>
          <td>{row.played}</td><td>{row.won}</td><td>{row.drawn}</td><td>{row.lost}</td>
          <td>{row.goalsFor}</td><td>{row.goalsAgainst}</td>
          <td>{diff > 0 ? `+${diff}` : diff}</td>
          <td><div className="team-form">{row.form.map((result, index) => <span className={`result-${result}`} key={index} title={result === "V" ? "Victoire" : result === "N" ? "Nul" : "Défaite"}>{result}</span>)}</div></td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}
