import Link from "next/link";
import { clubCode } from "@/lib/club-codes";
import { getLeagueData } from "@/data/repositories/league-repository";
import { CompetitionFilters } from "@/components/competition/competition-filters";
import { calculateStandings } from "@/rules/league";
import { getMatchSheet } from "./match-sheet-data";
import { MatchSheetView } from "./match-sheet";

export default async function LeaguePage({searchParams}:{searchParams:Promise<{season?:string;day?:string;view?:string;scope?:string;match?:string;side?:string}>}) {
  const q=await searchParams; const data=await getLeagueData(q.season,q.day); const ranking=q.view!=="results";
  const scope=q.scope==="home"?"home":q.scope==="away"?"away":"all";
  const names=new Map(data.clubs.map(c=>[c.id,clubCode(c.name)]));
  const fixtures=data.matches.filter(m=>m.matchday_id===data.day?.id);
  const selected=fixtures.find(m=>m.id===q.match)??fixtures[0];
  const eligibleDays=new Set(data.days.filter(d=>d.number<=(data.day?.number??Infinity)).map(d=>d.id));
  const seasonMatches=data.matches.filter(m=>eligibleDays.has(m.matchday_id));
  const participating=new Set(data.matches.flatMap(m=>[m.home_club_id,m.away_club_id]));
  const standings=calculateStandings(data.clubs.filter(c=>participating.has(c.id)),seasonMatches,scope);
  const href=(values:Record<string,string>)=>`/ligue-1?${new URLSearchParams({season:data.season?.id??"",day:data.day?.id??"",view:ranking?"ranking":"results",scope,...values})}`;
  const fullNames=new Map(data.clubs.map(c=>[c.id,c.name]));
  const club=(id:string)=>({id,name:fullNames.get(id)??names.get(id)??"—"});
  const side=q.side==="away"?"away":"home";
  const sheet=selected&&!ranking?await getMatchSheet(selected):null;
  return <main className={`app-page league-page league-page--${ranking?"ranking":"results"}`}><div className="competition-toolbar"><CompetitionFilters action="/ligue-1" seasons={data.seasons} days={data.days} seasonId={data.season?.id} dayId={data.day?.id} view={ranking?"ranking":"results"}/><nav className="section-tabs" aria-label="Ligue 1"><Link href={href({view:"results"})} className={!ranking?"is-active":""}>Résultats</Link><Link href={href({view:"ranking"})} className={ranking?"is-active":""}>Classement</Link></nav></div>
    <div className="fixture-strip">{fixtures.map(m=><Link className={selected?.id===m.id&&!ranking?"fixture-card is-active":"fixture-card"} key={m.id} href={href({view:"results",match:m.id})}><time dateTime={m.kickoff_at}>{new Intl.DateTimeFormat("fr-FR",{weekday:"short",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Paris"}).format(new Date(m.kickoff_at))}</time><span>{names.get(m.home_club_id)}<b>{m.home_score??"–"}</b></span><span>{names.get(m.away_club_id)}<b>{m.away_score??"–"}</b></span>{m.is_postponed&&<small>Reporté</small>}</Link>)}</div>
    {ranking?<><nav className="position-tabs" aria-label="Lieu des matchs">{[["all","Général"],["home","Domicile"],["away","Extérieur"]].map(([value,label])=><Link key={value} href={href({scope:value})} className={scope===value?"is-active":""}>{label}</Link>)}</nav><div className="table-wrap"><table><caption className="sr-only">Classement Ligue 1 jusqu’à la journée {data.day?.number}</caption><thead><tr>{["Pos.","Équipe","Pts","J.","G.","N.","P.","Pour","Contre","+/−","Forme"].map(s=><th key={s} scope="col">{s}</th>)}</tr></thead><tbody>{standings.map((row,i)=><tr key={row.id}><td>{i+1}</td><td><Link href={`/ligue-1/clubs/${row.id}`} title={row.name}>{clubCode(row.name)}</Link></td><td><strong>{row.points}</strong></td><td>{row.played}</td><td>{row.won}</td><td>{row.drawn}</td><td>{row.lost}</td><td>{row.goalsFor}</td><td>{row.goalsAgainst}</td><td>{row.goalsFor-row.goalsAgainst}</td><td><div className="team-form">{row.form.map((result,index)=><span className={`result-${result}`} key={index}>{result}</span>)}</div></td></tr>)}</tbody></table>{!standings.length&&<p className="detail-empty">Aucun classement disponible pour ce championnat.</p>}</div><p className="table-footer">Égalités : différence de buts, buts marqués, puis ordre alphabétique. Classement indicatif.</p></>:selected&&sheet?<MatchSheetView sheet={sheet} home={club(selected.home_club_id)} away={club(selected.away_club_id)} kickoff={selected.kickoff_at} postponed={selected.is_postponed} score={`${selected.home_score??"–"}-${selected.away_score??"–"}`} side={side} sideHref={value=>href({view:"results",match:selected.id,side:value})} backHref={href({view:"ranking"})}/>:<section className="empty-state"><h1>Ligue 1</h1><p>Aucun match programmé pour cette journée.</p></section>}
  </main>;
}
