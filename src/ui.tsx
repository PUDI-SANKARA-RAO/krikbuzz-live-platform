import { ArrowUpRight,AudioLines,ChevronRight,CircleAlert,Radio,Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Ball,Centre,Match } from './api'
import { teamNames } from './api'

export const message = (error:unknown) => error instanceof Error ? error.message : 'Something went wrong.'
export function ErrorBox({ error }:{ error:unknown }) {
  return error ? <p role="alert" className="error"><CircleAlert size={16}/>{message(error)}</p> : null
}
export function Skeleton() { return <div className="skeleton" role="status" aria-label="Loading"/> }
export function Team({ id,small = false }:{ id:string;small?:boolean }) {
  return <span className={`team-mark ${id} ${small ? 'small' : ''}`} aria-hidden="true">
    <span className={`flag ${id}`}>{id === 'ind' ? '🇮🇳' : id === 'aus' ? '🇦🇺' : id === 'eng' ? '🏴' : '🇿🇦'}</span>
  </span>
}
export function LivePill({ enabled = true }:{ enabled?:boolean }) {
  return <span className={enabled ? 'live-pill' : 'live-pill paused'}><i/>{enabled ? 'LIVE' : 'PAUSED'}</span>
}
export function SectionTitle({ children,aside }:{ children:React.ReactNode;aside?:React.ReactNode }) {
  return <div className="section-title"><h2>{children}</h2>{aside}</div>
}
export function Scorecard({ data,loading,error }:{ data?:Centre;loading:boolean;error:unknown }) {
  const score = data?.score
  const first = data?.match.team1Id ?? 'ind'
  const second = data?.match.team2Id ?? 'aus'
  const scoreFor = (id:string) => score?.team === id ? score : data?.otherScore?.team === id ? data.otherScore : null
  return <section className="scorecard" aria-label="Live scoreboard">
    <div className="stadium"/>
    <div className="score-content">
      <div className="score-top"><LivePill enabled={data?.match.enabled ?? false}/><span>T20 SIMULATION</span></div>
      <h2>{data?.match.title ?? 'India vs Australia'}</h2>
      <p className="venue">{data?.match.venue ?? 'Wankhede Stadium, Mumbai'}</p>
      <div className="teams">
        {[first,second].map(id => {
          const line = scoreFor(id)
          return <div className="team-line" key={id}>
            <Team id={id}/><div><strong>{teamNames[id]}</strong><small>{line ? `(${line.overs} ov)` : loading ? 'Loading score' : 'Yet to bat'}</small></div>
            <div className={`score ${line ? '' : 'unplayed'}`}>{line ? `${line.runs}/${line.wickets}` : '—'}</div>
          </div>
        })}
      </div>
      <div className="score-meta">
        <span><Radio size={14}/>{score ? `Innings ${(score.innings-1)%2+1}` : 'Match centre'}</span>
        <span>CRR <b>{score?.runRate?.toFixed(2) ?? '—'}</b></span>
        {score?.target != null && <><span>Target <b>{score.target}</b></span><span>RRR <b>{score.requiredRate?.toFixed(2) ?? '—'}</b></span></>}
      </div>
      <ErrorBox error={error}/>
    </div>
  </section>
}
export function BallMarker({ ball }:{ ball:Ball }) {
  const label = ball.is_wicket ? 'W' : ball.extraType === 'wide' ? 'Wd' : ball.extraType === 'no-ball' ? 'Nb'
    : ball.extraType === 'bye' ? 'B' : ball.extraType === 'leg-bye' ? 'Lb' : String(ball.runs)
  return <span title={ball.is_wicket ? 'Wicket' : ball.extraType ?? `${ball.runs} runs`}
    className={`ball ${ball.is_wicket ? 'wicket' : ball.runs === 6 ? 'six' : ball.runs === 4 ? 'four' : ''}`}>{label}</span>
}
export function Commentary({ balls,loading }:{ balls:Ball[];loading:boolean }) {
  return <section className="panel timeline">
    <SectionTitle aside={<AudioLines size={17}/>}>Ball-by-ball commentary</SectionTitle>
    {loading ? <Skeleton/> : !balls.length ? <p className="muted">The first delivery appears here when play begins.</p> :
      <ul>{balls.map(ball => <li key={ball.seq}><time>{ball.over-1}.{ball.ball}</time><BallMarker ball={ball}/>
        <div><b>{ball.bowler} to {ball.batter}</b><p>{ball.commentary ?? (ball.is_wicket ? 'Wicket — bowled.' : `${ball.runs} run${ball.runs === 1 ? '' : 's'}${ball.extraType ? ` · ${ball.extraType}` : ''}.`)}</p></div>
      </li>)}</ul>}
  </section>
}
export function Fixtures({ matches,loading,error }:{ matches:Match[];loading:boolean;error:unknown }) {
  return <section className="panel fixtures">
    <SectionTitle aside={<Link className="text-link" to="/app/fixtures">All fixtures <ChevronRight size={15}/></Link>}>Upcoming matches</SectionTitle>
    <ErrorBox error={error}/>
    {loading ? <Skeleton/> : !matches.length ? <p className="muted">There are no scheduled fixtures.</p> :
      <div className="fixtures-grid">{matches.map(match => <div className="fixture" key={match.id}>
        <small>{new Date(match.startTime).toLocaleDateString(undefined,{ month:'short',day:'numeric' })} · T20</small>
        <div className="fixture-team"><Team small id={match.team1Id}/>{teamNames[match.team1Id]}<span>vs</span><Team small id={match.team2Id}/>{teamNames[match.team2Id]}</div>
        <p className="muted">{match.venue}</p>
      </div>)}</div>}
  </section>
}
export function PredictPreview({ over }:{ over?:number }) {
  return <section className="panel predict-preview"><div className="feature-icon"><Trophy size={18}/></div>
    <h2>Call the next over.</h2><p>{over ? `How many runs will come from over ${over}?` : 'Pick a runs bracket and climb the leaderboard.'}</p>
    <Link className="button outline" to="/app/predictions">Make a prediction <ArrowUpRight size={16}/></Link>
  </section>
}
