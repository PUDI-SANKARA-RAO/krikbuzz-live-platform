# Database

`db/schema.ts` defines the relationships among teams, players, matches, innings, and persisted deliveries. Each match has an incrementing sequence, current innings and next tick timestamp. A delivery contains immutable scoring facts and a JSON event snapshot. Innings totals are maintained in the same transaction as their source deliveries.

Predictions are unique for a user, match, innings and over. A separate result table constrains each pick to a single score. Chat stores accepted and rejected decisions. Chat attempts enforce a rolling database limit per user. Commentary belongs to one delivery. Ask history belongs to the authenticated fan and the match explored. A signing key can be generated and stored in the server-only settings table when a signing secret is not supplied.

Drizzle-generated migrations are versioned under `netlify/database/migrations/`. Apply each directory’s SQL in order for independent development databases. Production uses Netlify Database migrations.
