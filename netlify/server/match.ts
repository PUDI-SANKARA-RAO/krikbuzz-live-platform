import { and, asc, desc, eq, gt, sql } from 'drizzle-orm'
import { db } from '../../db'
import * as s from '../../db/schema'
import { applyDelivery, generateDelivery, MAX_BALLS, overs, pointsFor, runRate } from './scoring.mjs'
import { problem } from './problem'

const rosters = {
  ind: ['Rohit Sharma','Shubman Gill','Virat Kohli','Suryakumar Yadav','Rishabh Pant','Hardik Pandya','Ravindra Jadeja','Axar Patel','Kuldeep Yadav','Jasprit Bumrah','Arshdeep Singh'],
  aus: ['Travis Head','David Warner','Mitchell Marsh','Glenn Maxwell','Marcus Stoinis','Tim David','Matthew Wade','Pat Cummins','Mitchell Starc','Adam Zampa','Josh Hazlewood'],
}
const playerId = (team: string, slot: number) => `${team}-${slot}`
export const playerName = (id: string) => {
  const [team, slot] = id.split('-')
  return rosters[team as keyof typeof rosters]?.[Number(slot)] ?? id
}
const bowler = (state: typeof s.innings.$inferSelect) => playerId(state.bowlingTeamId, 10 - Math.floor(state.legalBalls / 6) % 5)

let seeded: Promise<unknown> | undefined
export function seed() {
  seeded ??= db.transaction(async tx => {
    await tx.insert(s.teams).values([
      { id:'ind', name:'India', shortName:'IND' }, { id:'aus', name:'Australia', shortName:'AUS' },
      { id:'eng', name:'England', shortName:'ENG' }, { id:'sa', name:'South Africa', shortName:'SA' },
    ]).onConflictDoNothing()
    await tx.insert(s.players).values(Object.entries(rosters).flatMap(([teamId, names]) => names.map((name, slot) =>
      ({ id:playerId(teamId, slot), teamId, name, role:slot < 7 ? 'batter' : 'bowler' }),
    ))).onConflictDoNothing()
    await tx.insert(s.matches).values([
      { id:'demo', title:'India vs Australia', team1Id:'ind', team2Id:'aus', venue:'Wankhede Stadium, Mumbai', status:'live' },
      { id:'eng-sa', title:'England vs South Africa', team1Id:'eng', team2Id:'sa', venue:'Eden Gardens, Kolkata', status:'upcoming', startTime:new Date(Date.now() + 86400000) },
      { id:'aus-eng', title:'Australia vs England', team1Id:'aus', team2Id:'eng', venue:'Narendra Modi Stadium, Ahmedabad', status:'upcoming', startTime:new Date(Date.now() + 172800000) },
    ]).onConflictDoNothing()
    await tx.insert(s.innings).values({ matchId:'demo', inningsNumber:1, battingTeamId:'ind', bowlingTeamId:'aus' }).onConflictDoNothing()
  }).catch(error => { seeded = undefined; throw error })
  return seeded
}

type Connection = Pick<typeof db, 'select'>
type Innings = typeof s.innings.$inferSelect
async function readInnings(conn: Connection, id: string, number: number) {
  const [state] = await conn.select().from(s.innings).where(and(eq(s.innings.matchId,id),eq(s.innings.inningsNumber,number)))
  return state
}
async function chaseTarget(conn: Connection, state: Innings) {
  if (state.inningsNumber % 2) return null
  const first = await readInnings(conn, state.matchId, state.inningsNumber - 1)
  return first.totalRuns + 1
}
async function scoreboard(conn: Connection, state: Innings) {
  const target = await chaseTarget(conn, state)
  const runsNeeded = target === null ? null : Math.max(0, target - state.totalRuns)
  return {
    innings:state.inningsNumber, team:state.battingTeamId, runs:state.totalRuns, wickets:state.wickets,
    legalBalls:state.legalBalls, overs:overs(state.legalBalls), runRate:runRate(state.totalRuns,state.legalBalls),
    target, runsNeeded, requiredRate:runsNeeded === null ? null : runRate(runsNeeded, MAX_BALLS-state.legalBalls),
    striker:state.status === 'active' ? playerName(playerId(state.battingTeamId,state.striker)) : null,
    partner:state.status === 'active' ? playerName(playerId(state.battingTeamId,state.partner)) : null,
    bowler:state.status === 'active' ? playerName(bowler(state)) : null, inningsStatus:state.status,
  }
}

export async function getMatch(id: string) {
  const [match] = await db.select().from(s.matches).where(eq(s.matches.id,id))
  if (!match) throw problem(404,'Match not found.')
  return match
}
export async function matchCentre(id: string) {
  return db.transaction(async tx => {
    const [match] = await tx.select().from(s.matches).where(eq(s.matches.id,id))
    if (!match) throw problem(404,'Match not found.')
    const state = await readInnings(tx,id,match.currentInnings)
    if (!state) return { match, score:null, recent:[], otherScore:null, predictionOver:null, summary:null }
    const score = await scoreboard(tx,state)
    const [recent, other, summary] = await Promise.all([
      tx.select({ snapshot:s.balls.snapshot, commentary:s.commentary.commentaryText }).from(s.balls)
        .leftJoin(s.commentary,eq(s.commentary.ballId,s.balls.id)).where(and(eq(s.balls.matchId,id),sql`${s.balls.seq} <= ${match.seq}`))
        .orderBy(desc(s.balls.seq)).limit(24),
      state.inningsNumber % 2 ? null : readInnings(tx,id,state.inningsNumber - 1),
      tx.select().from(s.summaries).innerJoin(s.innings,eq(s.summaries.inningsId,s.innings.id))
        .where(eq(s.innings.matchId,id)).orderBy(desc(s.innings.inningsNumber)).limit(1),
    ])
    const currentOver = Math.floor(state.legalBalls / 6) + 1
    const started = recent.some(row => row.snapshot.innings === state.inningsNumber && row.snapshot.over === currentOver)
    const next = state.status === 'complete' ? 1 : currentOver + Number(started)
    return { match, score, recent:recent.map(row => ({ ...row.snapshot, commentary:row.commentary })),
      otherScore:other ? await scoreboard(tx,other) : null,
      predictionOver:next <= 20 ? { innings:state.inningsNumber + Number(state.status === 'complete'), over:next } : null,
      summary:summary?.[0]?.innings_summaries.highlights ?? null }
  },{ isolationLevel:'repeatable read',accessMode:'read only' })
}

export async function since(id: string, cursor: number, limit?: number) {
  const query = db.select({ snapshot:s.balls.snapshot }).from(s.balls)
    .where(and(eq(s.balls.matchId,id),gt(s.balls.seq,cursor))).orderBy(asc(s.balls.seq)).$dynamic()
  const records = await (limit ? query.limit(limit) : query)
  return records.map(row => row.snapshot)
}

async function finishOver(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], state: Innings, over: number) {
  const [actual] = await tx.select({ runs:sql<number>`coalesce(sum(${s.balls.totalRuns}),0)::int` }).from(s.balls)
    .where(and(eq(s.balls.inningsId,state.id),eq(s.balls.overNumber,over)))
  const picks = await tx.select().from(s.predictions).where(and(eq(s.predictions.matchId,state.matchId),
    eq(s.predictions.innings,state.inningsNumber),eq(s.predictions.overNumber,over),eq(s.predictions.status,'locked')))
  for (const pick of picks) {
    const awardedPoints = pointsFor(pick.bucket,actual.runs)
    await tx.insert(s.predictionResults).values({ predictionId:pick.id,actualRuns:actual.runs,awardedPoints })
    await tx.update(s.predictions).set({ points:awardedPoints,status:'scored' }).where(eq(s.predictions.id,pick.id))
  }
}

export async function deliver(id: string, manual = false) {
  return db.transaction(async tx => {
    const [match] = await tx.select().from(s.matches).where(eq(s.matches.id,id)).for('update')
    if (!match) throw problem(404,'Match not found.')
    if (match.status === 'upcoming') throw problem(409,'This fixture has not started.')
    if (!manual && (!match.enabled || match.nextBall.getTime() > Date.now())) return null
    let state = await readInnings(tx,id,match.currentInnings)
    if (state.status === 'complete') {
      const switchSides = state.inningsNumber % 2 === 1
      const [next] = await tx.insert(s.innings).values({ matchId:id,inningsNumber:state.inningsNumber + 1,
        battingTeamId:switchSides ? state.bowlingTeamId : state.battingTeamId,
        bowlingTeamId:switchSides ? state.battingTeamId : state.bowlingTeamId }).returning()
      state = next
    }
    const over = Math.floor(state.legalBalls / 6) + 1
    const ball = state.legalBalls % 6 + 1
    await tx.update(s.predictions).set({ status:'locked' }).where(and(eq(s.predictions.matchId,id),
      eq(s.predictions.innings,state.inningsNumber),eq(s.predictions.overNumber,over),eq(s.predictions.status,'open')))
    const outcome = generateDelivery()
    const updated = applyDelivery(state,outcome,await chaseTarget(tx,state))
    const seq = match.seq + 1
    const batterId = playerId(state.battingTeamId,state.striker)
    const bowlerId = bowler(state)
    const createdAt = new Date()
    const event = { type:'ball', matchId:id, seq, innings:state.inningsNumber, over, ball,
      batter:playerName(batterId), bowler:playerName(bowlerId), batterId, bowlerId,
      runs:outcome.batterRuns + outcome.extras, total_runs:outcome.batterRuns + outcome.extras,
      wickets:updated.wickets, is_legal:outcome.isLegal, is_wicket:outcome.isWicket, ...outcome,
      createdAt:createdAt.toISOString(), score:await scoreboard(tx,updated) }
    const [stored] = await tx.insert(s.balls).values({ ...outcome, matchId:id, inningsId:state.id,
      seq,overNumber:over,ballNumber:ball,batterId,bowlerId,totalRuns:event.runs,snapshot:event,createdAt }).returning()
    await tx.update(s.innings).set(updated).where(eq(s.innings.id,state.id))
    await tx.update(s.matches).set({ seq,currentInnings:state.inningsNumber,nextBall:new Date(Date.now() + 2200) }).where(eq(s.matches.id,id))
    if (updated.status === 'complete' || outcome.isLegal && updated.legalBalls % 6 === 0) {
      await finishOver(tx,state,over)
    }
    if (updated.status === 'complete') {
      await tx.update(s.predictions).set({ status:'void' }).where(and(eq(s.predictions.matchId,id),
        eq(s.predictions.innings,state.inningsNumber),eq(s.predictions.status,'open')))
    }
    return { event, stored, updated }
  })
}

export async function predict(id: string, userId: string, input: { innings:number,over:number,bucket:string }) {
  return db.transaction(async tx => {
    const [match] = await tx.select().from(s.matches).where(eq(s.matches.id,id)).for('update')
    if (!match || match.status !== 'live') throw problem(404,'Live match not found.')
    const state = await readInnings(tx,id,match.currentInnings)
    const current = Math.floor(state.legalBalls / 6) + 1
    const [existing] = await tx.select({ id:s.balls.id }).from(s.balls)
      .where(and(eq(s.balls.inningsId,state.id),eq(s.balls.overNumber,current))).limit(1)
    const expected = state.status === 'complete' ? 1 : current + Number(Boolean(existing))
    if (input.innings !== state.inningsNumber + Number(state.status === 'complete') || input.over !== expected || expected > 20)
      throw problem(409,'That over is locked or is not the next available over.')
    const [pick] = await tx.insert(s.predictions).values({ userId,matchId:id,innings:input.innings,overNumber:input.over,bucket:input.bucket })
      .onConflictDoNothing().returning()
    if (!pick) throw problem(409,'You already predicted this over.')
    return pick
  })
}
