import { getDatabase } from '@netlify/database'
import { drizzle } from 'drizzle-orm/netlify-db'
import * as schema from './schema'

const client = getDatabase(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : undefined)
export const db = drizzle({ client, schema })
