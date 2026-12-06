import Link from "next/link";
import { clubCode } from "@/lib/club-codes";
import { getJerseyImage } from "@/lib/jersey-map";
import { getLeagueData } from "@/data/repositories/league-repository";
import { CompetitionFilters } from "@/components/competition/competition-filters";
import { calculateStandings } from "@/rules/league";
import { clubShortName } from "@/lib/names";
import { getMatchSheet } from "./match-sheet-data";
import { RankingTable, rankingSorts, defaultDir, type RankingSort } from "./ranking-table";
import { MatchSheetView } from "./match-sheet";

/** Figma strip date: "VEN 20:45". */
const kickoffShort=(iso:string)=>new Intl.DateTimeFormat("fr-FR",{weekday:"short",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Paris"}).format(new Date(iso)).replace(".","").toUpperCase();
/** Figma: "Championnat 2026/2027" (the years of the season name when it has them). */
const seasonLabel=(name?:string)=>{const years=name?.match(/\d{4}\s*[\/-]\s*\d{2,4}/)?.[0]; return years?`Championnat ${years.replace(/\s/g,"")}`:name??"Championnat";};

export default async function LeaguePage({searchParams}:{searchParams:Promise<{season?:string;day?:string;view?:string;scope?:string;match?:string;side?:string;sort?:string;dir?:string}>}) {
  const q=await searchParams; const data=await getLeagueData(q.season,q.day); const ranking=q.view!=="results";
  const scope=q.scope==="home"?"home":q.scope==="away"?"away":"all";
  const names=new Map(data.clubs.map(c=>[c.id,clubCode(c.name)]));
  const fixtures=data.matches.filter(m=>m.matchday_id===data.day?.id);
  const selected=fixtures.find(m=>m.id===q.match)??fixtures[0];
  const eligibleDays=new Set(data.days.filter(d=>d.number<=(data.day?.number??Infinity)).map(d=>d.id));
  const seasonMatches=data.matches.filter(m=>eligibleDays.has(m.matchday_id));
  const participating=new Set(data.matches.flatMap(m=>[m.home_club_id,m.away_club_id]));
  const standings=calculateStandings(data.clubs.filter(c=>participating.has(c.id)),seasonMatches,scope);
  /* Movement arrows compare with the table as it stood after the previous matchday. */
  const dayNumber=data.day?.number; const previousDays=new Set(data.days.filter(d=>dayNumber!==undefined&&d.number<dayNumber).map(d=>d.id));
  const previousRanks=previousDays.size?new Map(calculateStandings(data.clubs.filter(c=>participating.has(c.id)),data.matches.filter(m=>previousDays.has(m.matchday_id)),scope).map((r,i)=>[r.id,i+1])):null;
  const sort=(rankingSorts as string[]).includes(q.sort??"")?q.sort as RankingSort:"pos"; const dir=q.dir==="asc"||q.dir==="desc"?q.dir:defaultDir(sort);
  const href=(values:Record<string,string>)=>`/ligue-1?${new URLSearchParams({season:data.season?.id??"",day:data.day?.id??"",view:ranking?"ranking":"results",scope,...values})}`;
  const fullNames=new Map(data.clubs.map(c=>[c.id,c.name]));
  const club=(id:string)=>({id,name:fullNames.get(id)??names.get(id)??"—"});
  const side=q.side==="away"?"away":"home";
  const sortedDays=[...data.days].sort((a,b)=>a.number-b.number); const dayIndex=sortedDays.findIndex(d=>d.id===data.day?.id);
  const prevDay=dayIndex>0?sortedDays[dayIndex-1]:undefined; const nextDay=dayIndex>=0?sortedDays[dayIndex+1]:undefined;
  const sheet=selected&&!ranking?await getMatchSheet(selected):null;
  return <main className={`app-page league-page league-page--${ranking?"ranking":"results"}`}><div className="competition-toolbar">{ranking&&<CompetitionFilters action="/ligue-1" seasons={data.seasons} days={data.days} seasonId={data.season?.id} dayId={data.day?.id} view="ranking"/>}<nav className="section-tabs" aria-label="Ligue 1"><Link href={href({view:"results"})} className={!ranking?"is-active":""}>Résultats</Link><Link href={href({view:"ranking"})} className={ranking?"is-active":""}>Classement</Link></nav></div>
    <div className="fixture-strip">{fixtures.map(m=><Link className={selected?.id===m.id&&!ranking?"fixture-card is-active":"fixture-card"} key={m.id} href={href({view:"results",match:m.id})}><time dateTime={m.kickoff_at}>{kickoffShort(m.kickoff_at)}</time>{[[m.home_club_id,m.home_score],[m.away_club_id,m.away_score]].map(([id,goals],i)=><span key={i}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={getJerseyImage(fullNames.get(id as string))} alt="" width={12} height={12}/><i className="fx-full">{clubShortName(fullNames.get(id as string))||names.get(id as string)}</i><i className="fx-code">{names.get(id as string)}</i><b>{goals??"–"}</b></span>)}{m.is_postponed&&<small>Reporté</small>}</Link>)}</div>
    <div className="lf-bar">{ranking?<span/>:<Link className="lf-back" href={href({view:"ranking"})}>Voir le classement</Link>}<div className="lf-controls"><details className="lf-season"><summary>{seasonLabel(data.season?.name)}<svg width="8" height="8" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 4.5 3 3 3-3"/></svg></summary><ul>{data.seasons.map(s=><li key={s.id}><Link href={`/ligue-1?${new URLSearchParams({season:s.id,view:ranking?"ranking":"results"})}`} aria-current={s.id===data.season?.id?"true":undefined}>{seasonLabel(s.name)}</Link></li>)}</ul></details><nav className="lf-day" aria-label="Journée">{prevDay?<Link href={href({day:prevDay.id})} aria-label={`Journée ${prevDay.number}`}>‹</Link>:<span aria-hidden="true">‹</span>}<b>J{data.day?.number??"–"}</b>{nextDay?<Link href={href({day:nextDay.id})} aria-label={`Journée ${nextDay.number}`}>›</Link>:<span aria-hidden="true">›</span>}</nav></div></div>
    {ranking?<><div className="l1-ranking"><nav className="position-tabs" aria-label="Lieu des matchs">{[["all","Général"],["home","Domicile"],["away","Extérieur"]].map(([value,label])=><Link key={value} href={href({scope:value})} className={scope===value?"is-active":""}>{label}</Link>)}</nav><RankingTable standings={standings} previousRanks={previousRanks} sort={sort} dir={dir} sortHref={(key,d)=>href({sort:key,dir:d})}/>{!standings.length&&<p className="detail-empty">Aucun classement disponible pour ce championnat.</p>}</div><p className="table-footer">Égalités : différence de buts, buts marqués, puis ordre alphabétique. Classement indicatif.</p></>:selected&&sheet?<MatchSheetView sheet={sheet} home={club(selected.home_club_id)} away={club(selected.away_club_id)} kickoff={selected.kickoff_at} postponed={selected.is_postponed} score={`${selected.home_score??"–"}-${selected.away_score??"–"}`} side={side} sideHref={value=>href({view:"results",match:selected.id,side:value})}/>:<section className="empty-state"><h1>Ligue 1</h1><p>Aucun match programmé pour cette journée.</p></section>}
  </main>;
}
