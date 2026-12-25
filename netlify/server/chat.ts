import { and, desc, eq, gt, lt, sql } from 'drizzle-orm'
import { db } from '../../db'
import * as s from '../../db/schema'
import { moderate } from './ai'
import { redisLimit } from './bus'
import { problem } from './problem'

export async function history(matchId: string) {
  const messages = await db.select({ id:s.chatMessages.id,userId:s.chatMessages.userId,name:s.users.name,
    text:s.chatMessages.text,createdAt:s.chatMessages.createdAt }).from(s.chatMessages)
    .innerJoin(s.users,eq(s.users.id,s.chatMessages.userId))
    .where(and(eq(s.chatMessages.matchId,matchId),eq(s.chatMessages.moderationStatus,'allowed')))
    .orderBy(desc(s.chatMessages.id)).limit(100)
  return messages.reverse()
}

export async function postChat(matchId: string, user: { id:string,name:string }, text: string) {
  const tooFast = () => problem(429,'You can send up to five messages every ten seconds.')
  if (!await redisLimit(user.id)) throw tooFast()
  await db.transaction(async tx => {
    await tx.select({ id:s.users.id }).from(s.users).where(eq(s.users.id,user.id)).for('update')
    const cutoff = new Date(Date.now()-10000)
    await tx.delete(s.chatAttempts).where(and(eq(s.chatAttempts.userId,user.id),lt(s.chatAttempts.createdAt,cutoff)))
    const [window] = await tx.select({ count:sql<number>`count(*)::int` }).from(s.chatAttempts)
      .where(and(eq(s.chatAttempts.userId,user.id),gt(s.chatAttempts.createdAt,cutoff)))
    if (window.count >= 5) throw tooFast()
    await tx.insert(s.chatAttempts).values({ userId:user.id })
  })
  let allowed
  try { allowed = await moderate(text) } catch {
    console.warn('Gemini moderation unavailable.')
    throw problem(503,'Chat moderation is temporarily unavailable. Try again shortly.')
  }
  const [row] = await db.insert(s.chatMessages).values({ matchId,userId:user.id,text,
    moderationStatus:allowed ? 'allowed' : 'blocked' }).returning()
  if (!allowed) throw problem(422,'That message did not pass moderation. Please keep the discussion respectful.')
  return { id:row.id,name:user.name,userId:user.id,text:row.text,createdAt:row.createdAt }
}
