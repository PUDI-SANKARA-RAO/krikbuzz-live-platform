# Krikbuzz Live

- `src/` contains the React match centre. TanStack Query handles API state, Zustand holds the current session, and `live.ts` handles sequence replay for the browser. Frontend routes deep-link under `/app/`.
- `netlify/server/index.ts` owns API routing and attaches the native WebSocket upgrade. Backend modules cover authentication, match state, deliveries, predictions, chat, AI, and realtime delivery.
- `db/schema.ts` is the PostgreSQL schema. Generate migrations with `npx drizzle-kit generate --name descriptive_name`. Review the SQL under `netlify/database/migrations/`.
- Every writer that starts a delivery or changes a prediction window must serialize on the match row. Broadcast only after commit. Socket state is disposable and the database retains replay.
- Use structured Gemini outputs and render validated choices from stored facts. Never render unchecked model-generated cricket facts or log raw provider errors.
- Keep API and WebSocket routes out of the SPA rewrite. Use relative same-origin API paths.
- `tests/` contains native Node tests. Deployed integration tests create records and require an isolated target.
