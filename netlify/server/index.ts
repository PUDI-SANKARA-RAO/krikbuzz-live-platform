import { createServer } from 'node:http'
import express from 'express'
import { getContext, onStart, onShutdown } from '@netlify/server'
import { and, desc, eq, sql } from 'drizzle-orm'
import { z, ZodError } from 'zod'
import { db } from '../../db'
import * as s from '../../db/schema'
import { authenticate,provisionAdmin,register,requireUser } from './auth'
import { getMatch,matchCentre,predict,seed,since } from './match'
import { ask } from './ai'
import { history,postChat } from './chat'
import { attachRealtime,emit,generateBall,receive } from './realtime'
import { buckets } from './scoring.mjs'
import { problem } from './problem'
import { connectBus } from './bus'

export const config = { path:['/api/*','/ws'] }
const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit:'8kb' }))
app.use('/api',(_req,res,next) => {
  res.set({ 'Cache-Control':'no-store','X-Content-Type-Options':'nosniff' })
  next()
})
app.get('/api/health',(_req,res) => { res.json({ status:'ok' }) })
app.post('/api/auth/signup',async (req,res) => { res.status(201).json(await register(req.body)) })
app.post('/api/auth/login',async (req,res) => { res.json(await authenticate(req.body)) })
app.get('/api/auth/me',async (req,res) => { res.json({ user:await requireUser(req.headers.authorization) }) })
app.get('/api/matches',async (_req,res) => {
  res.json(await db.select().from(s.matches).orderBy(s.matches.startTime))
})
app.get('/api/matches/:id',async (req,res) => { res.json(await matchCentre(req.params.id)) })
app.get('/api/matches/:id/balls',async (req,res) => {
  const cursor = z.coerce.number().int().nonnegative().max(2147483647).parse(req.query.since ?? 0)
  await getMatch(req.params.id)
  res.json({ balls:await since(req.params.id,cursor) })
})
const prediction = z.object({ innings:z.number().int().positive(),over:z.number().int().min(1).max(20),bucket:z.enum(buckets) })
app.post('/api/matches/:id/predictions',async (req,res) => {
  const user = await requireUser(req.headers.authorization)
  res.status(201).json(await predict(req.params.id,user.id,prediction.parse(req.body)))
})
app.get('/api/matches/:id/predictions',async (req,res) => {
  const user = await requireUser(req.headers.authorization)
  const records = await db.select({ prediction:s.predictions,result:s.predictionResults }).from(s.predictions)
    .leftJoin(s.predictionResults,eq(s.predictions.id,s.predictionResults.predictionId))
    .where(and(eq(s.predictions.matchId,req.params.id),eq(s.predictions.userId,user.id)))
    .orderBy(desc(s.predictions.id)).limit(100)
  res.json(records)
})
app.get('/api/matches/:id/leaderboard',async (req,res) => {
  await getMatch(req.params.id)
  const points = sql<number>`sum(${s.predictionResults.awardedPoints})::int`
  const correct = sql<number>`count(*) filter (where ${s.predictionResults.awardedPoints}=10)::int`
  const rows = await db.select({ id:s.users.id,name:s.users.name,points,correct,total:sql<number>`count(*)::int` })
    .from(s.predictionResults).innerJoin(s.predictions,eq(s.predictionResults.predictionId,s.predictions.id))
    .innerJoin(s.users,eq(s.predictions.userId,s.users.id)).where(eq(s.predictions.matchId,req.params.id))
    .groupBy(s.users.id,s.users.name).orderBy(desc(points),desc(correct),s.users.id)
  res.json(rows.map((row,index) => ({ ...row,rank:index+1,accuracy:Math.round(row.correct*100/row.total) })))
})
const message = z.object({ text:z.string().trim().min(1).max(280) })
app.get('/api/matches/:id/chat',async (req,res) => {
  await getMatch(req.params.id)
  res.json(await history(req.params.id))
})
app.post('/api/matches/:id/chat',async (req,res) => {
  const user = await requireUser(req.headers.authorization)
  await getMatch(req.params.id)
  const chat = await postChat(req.params.id,user,message.parse(req.body).text)
  emit({ type:'chat',matchId:req.params.id,message:chat })
  res.status(201).json(chat)
})
const question = z.object({ question:z.string().trim().min(3).max(300) })
app.post('/api/matches/:id/ask',async (req,res) => {
  const user = await requireUser(req.headers.authorization)
  const input = question.parse(req.body)
  await getMatch(req.params.id)
  try { res.json({ answer:await ask(req.params.id,user.id,input.question) }) }
  catch {
    console.warn('Match assistant could not retrieve and classify its answer.')
    throw problem(503,'The match assistant is temporarily unavailable.')
  }
})
app.post('/api/matches/:id/simulate',async (req,res) => {
  await requireUser(req.headers.authorization,true)
  const result = await generateBall(req.params.id,true)
  if (!result) throw problem(409,'No delivery was generated.')
  getContext().waitUntil(result.enrichment)
  res.status(201).json(result.event)
})
app.patch('/api/admin/simulator',async (req,res) => {
  await requireUser(req.headers.authorization,true)
  const { enabled } = z.object({ enabled:z.boolean() }).parse(req.body)
  await db.update(s.matches).set({ enabled }).where(eq(s.matches.id,'demo'))
  emit({ type:'match_status',matchId:'demo',enabled })
  res.json({ enabled })
})
app.get('/api/admin',async (req,res) => {
  await requireUser(req.headers.authorization,true)
  const count = sql<number>`count(*)::int`
  const [matches,[users],[balls],[questions],moderation] = await Promise.all([
    db.select().from(s.matches),db.select({ count }).from(s.users),db.select({ count }).from(s.balls),
    db.select({ count }).from(s.askHistory),
    db.select({ id:s.chatMessages.id,status:s.chatMessages.moderationStatus,createdAt:s.chatMessages.createdAt })
      .from(s.chatMessages).orderBy(desc(s.chatMessages.id)).limit(20),
  ])
  res.json({ matches,users:users.count,balls:balls.count,questions:questions.count,moderation,status:'ok' })
})
app.use((_req,res) => { res.status(404).json({ error:'Endpoint not found.' }) })
app.use((error: Error & { status?:number },_req: express.Request,res: express.Response,_next: express.NextFunction) => {
  if (error instanceof ZodError) {
    const issue = error.issues[0]
    res.status(422).json({ error:`${issue.path.join('.') || 'Input'}: ${issue.message}` })
    return
  }
  const status = error.status ?? 500
  if (status >= 500) console.error('API request failed.',{ status })
  res.status(status).json({ error:status === 500 ? 'The server could not complete your request.' : error.message })
})

const server = createServer(app)
const closeSockets = attachRealtime(server)
onStart(async () => {
  if (process.env.JWT_SECRET && Buffer.byteLength(process.env.JWT_SECRET) < 32)
    throw new Error('JWT_SECRET must be at least 32 bytes.')
  await seed()
  await provisionAdmin()
  connectBus(receive)
})
onShutdown(closeSockets)
export default server
