import { pgTable, text, integer, serial, timestamp, boolean, unique, index, jsonb } from 'drizzle-orm/pg-core'

const time = (name: string) => timestamp(name, { withTimezone: true }).notNull().defaultNow()
export const users = pgTable('users', {
  id: text().primaryKey(), name: text().notNull(), email: text().notNull().unique(),
  passwordHash: text('password_hash').notNull(), role: text().notNull().default('fan'), createdAt: time('created_at'),
})
export const teams = pgTable('teams', {
  id: text().primaryKey(), name: text().notNull(), shortName: text('short_name').notNull(), logoUrl: text('logo_url'),
})
export const players = pgTable('players', {
  id: text().primaryKey(), name: text().notNull(), teamId: text('team_id').notNull().references(() => teams.id), role: text().notNull(),
})
export const matches = pgTable('matches', {
  id: text().primaryKey(), title: text().notNull(), team1Id: text('team1_id').notNull().references(() => teams.id),
  team2Id: text('team2_id').notNull().references(() => teams.id), status: text().notNull(), venue: text().notNull(),
  startTime: time('start_time'), currentInnings: integer('current_innings').notNull().default(1), createdAt: time('created_at'),
  seq: integer().notNull().default(0), enabled: boolean().notNull().default(true), nextBall: time('next_ball'),
})
export const innings = pgTable('innings', {
  id: serial().primaryKey(), matchId: text('match_id').notNull().references(() => matches.id),
  inningsNumber: integer('innings_number').notNull(),
  battingTeamId: text('batting_team_id').notNull().references(() => teams.id),
  bowlingTeamId: text('bowling_team_id').notNull().references(() => teams.id),
  totalRuns: integer('total_runs').notNull().default(0), wickets: integer().notNull().default(0),
  legalBalls: integer('legal_balls').notNull().default(0), status: text().notNull().default('active'),
  striker: integer().notNull().default(0), partner: integer().notNull().default(1),
}, t => [unique().on(t.matchId, t.inningsNumber)])
export const balls = pgTable('balls', {
  id: serial().primaryKey(), matchId: text('match_id').notNull().references(() => matches.id),
  inningsId: integer('innings_id').notNull().references(() => innings.id), seq: integer().notNull(),
  overNumber: integer('over_number').notNull(), ballNumber: integer('ball_number').notNull(),
  batterId: text('batter_id').notNull().references(() => players.id),
  bowlerId: text('bowler_id').notNull().references(() => players.id),
  batterRuns: integer('batter_runs').notNull(), extras: integer().notNull(), totalRuns: integer('total_runs').notNull(),
  extraType: text('extra_type'), isLegal: boolean('is_legal').notNull(), isWicket: boolean('is_wicket').notNull(),
  wicketType: text('wicket_type'), commentaryLease: timestamp('commentary_lease', { withTimezone:true }), snapshot: jsonb().notNull(), createdAt: time('created_at'),
}, t => [unique().on(t.matchId, t.seq), index().on(t.inningsId, t.overNumber)])
export const predictions = pgTable('predictions', {
  id: serial().primaryKey(), userId: text('user_id').notNull().references(() => users.id),
  matchId: text('match_id').notNull().references(() => matches.id),
  innings: integer().notNull(), overNumber: integer('over_number').notNull(), bucket: text().notNull(),
  points: integer().notNull().default(0), status: text().notNull().default('open'), createdAt: time('created_at'),
}, t => [unique().on(t.userId, t.matchId, t.innings, t.overNumber), index().on(t.matchId, t.innings, t.overNumber)])
export const predictionResults = pgTable('prediction_results', {
  id: serial().primaryKey(), predictionId: integer('prediction_id').notNull().unique().references(() => predictions.id),
  actualRuns: integer('actual_runs').notNull(), awardedPoints: integer('awarded_points').notNull(), scoredAt: time('scored_at'),
})
export const chatMessages = pgTable('chat_messages', {
  id: serial().primaryKey(), userId: text('user_id').notNull().references(() => users.id),
  matchId: text('match_id').notNull().references(() => matches.id), text: text().notNull(),
  moderationStatus: text('moderation_status').notNull(), createdAt: time('created_at'),
}, t => [index().on(t.matchId, t.id)])
export const chatAttempts = pgTable('chat_attempts', {
  id: serial().primaryKey(), userId: text('user_id').notNull().references(() => users.id), createdAt: time('created_at'),
}, t => [index().on(t.userId, t.createdAt)])
export const commentary = pgTable('commentary', {
  id: serial().primaryKey(), ballId: integer('ball_id').notNull().unique().references(() => balls.id),
  commentaryText: text('commentary_text').notNull(), createdAt: time('created_at'),
})
export const askHistory = pgTable('ask_history', {
  id: serial().primaryKey(), userId: text('user_id').notNull().references(() => users.id),
  matchId: text('match_id').notNull().references(() => matches.id), question: text().notNull(),
  answer: text().notNull(), createdAt: time('created_at'),
})
export const summaries = pgTable('innings_summaries', {
  inningsId: integer('innings_id').primaryKey().references(() => innings.id), highlights: jsonb().notNull(),
})
export const settings = pgTable('settings', { key: text().primaryKey(), value: text().notNull() })
