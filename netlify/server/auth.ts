import { randomBytes, randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { SignJWT, jwtVerify } from 'jose'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../../db'
import { settings, users } from '../../db/schema'
import { problem } from './problem'

const email = z.string().trim().toLowerCase().email().max(254)
const password = z.string().min(10).max(72).refine(value => Buffer.byteLength(value) <= 72, 'Password exceeds 72 bytes.')
const signup = z.object({ name:z.string().trim().min(2).max(60), email, password })
const login = z.object({ email,password })
const publicUser = ({ id,name,email,role }: typeof users.$inferSelect) => ({ id,name,email,role })
let keyPromise: Promise<Uint8Array> | undefined

async function readKey() {
  if (process.env.JWT_SECRET) {
    if (Buffer.byteLength(process.env.JWT_SECRET) < 32) throw new Error('JWT signing configuration requires at least 32 bytes.')
    return Buffer.from(process.env.JWT_SECRET)
  }
  const [existing] = await db.select().from(settings).where(eq(settings.key,'jwt_signing_key'))
  if (existing) return Buffer.from(existing.value,'hex')
  await db.insert(settings).values({ key:'jwt_signing_key',value:randomBytes(32).toString('hex') }).onConflictDoNothing()
  const [stored] = await db.select().from(settings).where(eq(settings.key,'jwt_signing_key'))
  return Buffer.from(stored.value,'hex')
}
function key() {
  keyPromise ??= readKey().catch(error => { keyPromise = undefined; throw error })
  return keyPromise
}

async function issue(user: typeof users.$inferSelect) {
  const token = await new SignJWT({}).setProtectedHeader({ alg:'HS256' }).setSubject(user.id)
    .setIssuer('krikbuzz-live').setAudience('krikbuzz-fans').setIssuedAt().setExpirationTime('2h').sign(await key())
  return { token,user:publicUser(user) }
}

export async function register(body: unknown) {
  const input = signup.parse(body)
  const adminAddress = email.safeParse(process.env.ADMIN_EMAIL)
  if (adminAddress.success && input.email === adminAddress.data)
    throw problem(409,'This email is unavailable for registration.')
  const [user] = await db.insert(users).values({ id:randomUUID(),name:input.name,email:input.email,
    passwordHash:await bcrypt.hash(input.password,12),role:'fan' }).onConflictDoNothing({ target:users.email }).returning()
  if (!user) throw problem(409,'An account already uses that email.')
  return issue(user)
}

const dummyHash = bcrypt.hash(randomBytes(24).toString('hex'),12)
export async function authenticate(body: unknown) {
  const input = login.parse(body)
  const [user] = await db.select().from(users).where(eq(users.email,input.email))
  const valid = await bcrypt.compare(input.password,user?.passwordHash ?? await dummyHash)
  if (!user || !valid) throw problem(401,'Email or password is incorrect.')
  return issue(user)
}

export async function requireUser(header?: string, admin = false) {
  const token = header?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) throw problem(401,'Sign in to continue.')
  const signingKey = await key()
  const result = await jwtVerify(token,signingKey,{ algorithms:['HS256'],issuer:'krikbuzz-live',audience:'krikbuzz-fans' })
    .catch(() => { throw problem(401,'Your session expired or is invalid. Sign in again.') })
  const [user] = await db.select().from(users).where(eq(users.id,result.payload.sub ?? ''))
  if (!user) throw problem(401,'Your account is unavailable.')
  if (admin && user.role !== 'admin') throw problem(403,'Administrator access is required.')
  return publicUser(user)
}

export async function provisionAdmin() {
  const { ADMIN_EMAIL,ADMIN_PASSWORD } = process.env
  if (!ADMIN_EMAIL && !ADMIN_PASSWORD) return
  const parsedEmail = email.safeParse(ADMIN_EMAIL)
  if (!parsedEmail.success) {
    console.warn('Administrator provisioning skipped: ADMIN_EMAIL must be a valid email address.')
    return
  }
  const address = parsedEmail.data
  const [existing] = await db.select().from(users).where(eq(users.email,address))
  if (existing) {
    if (existing.role !== 'admin') console.warn('Configured administrator email is already registered. Resolve ownership before provisioning.')
    return
  }
  const parsedPassword = password.safeParse(ADMIN_PASSWORD)
  if (!parsedPassword.success) {
    console.warn('Administrator provisioning skipped: ADMIN_PASSWORD must be at least 10 characters and no more than 72 UTF-8 bytes.')
    return
  }
  await db.insert(users).values({ id:randomUUID(),name:'Match Administrator',email:address,
    passwordHash:await bcrypt.hash(parsedPassword.data,12),role:'admin' }).onConflictDoNothing({ target:users.email })
}
