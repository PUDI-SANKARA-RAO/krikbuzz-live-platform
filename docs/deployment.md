# Deployment

The linked Netlify project builds the frontend with Vite and publishes `dist/`. It detects the Node.js server entry at `netlify/server/index.ts`. The server handles `/api/*` and `/ws`. The SPA fallback covers `/app/*`, so upgrades and API requests reach the server. Production uses same-origin HTTPS and WSS.

Netlify Database supplies its connection at runtime and applies the versioned migrations. Boot creates the demo and two future example fixtures if absent. Scores and fan records are written at runtime. The two future fixtures are schedule entries. Only `demo` is a playable simulation.

Gemini calls use the Netlify AI Gateway by default. `GEMINI_MODEL` may select another supported Gemini model. Online systems should monitor AI credit use, model latency, and quota errors. Optional `JWT_SECRET` overrides automatic signing-key provisioning. An override requires at least 32 bytes and must be the same on every instance. Changing keys invalidates current sessions.

Configure `REDIS_URL` with the connection URL of a managed Redis instance supporting TLS, Lua scripts, and Pub/Sub. Both server instances must see the same database and Redis instance. In the absence of Redis, ball delivery still uses PostgreSQL sequence reads, chat uses a database-enforced rate limit, and chat on another instance can refresh via HTTP history. The Free plan runs one Netlify Server instance, so two-instance Pub/Sub needs a plan with multiple instances or an equivalent test environment.

For an admin, follow the provisioning steps in the README. Scope secret configuration to server runtime. Keep preview and production on separate databases and separate Redis where possible. Vite client code never reads server environment variables.

## Smoke checks

1. Open the deployed page and verify that `GET /api/health` returns the JSON health response and `GET /api/matches` lists `demo`.
2. Keep two match pages open. Confirm both scores move and reconnect one page after disconnecting it.
3. Use a fan account to submit a prediction and confirm that administration returns 403 with the fan token.
4. Check the next over’s result, chat moderation, and the match assistant with representative questions.
5. Run the integrated suite against an isolated deploy and check timing with the expected concurrent workload.

A health response checks the HTTP entry point only. If match requests fail, check migration application, database provisioning, and startup logs. If upgrades return HTML, check SPA rewrites and server routing. If `/ws` connects but play does not advance, check the admin simulator toggle and whether the browser tab is visible. If Gemini returns errors, check the gateway model and account quota. Chat fails closed during moderation outages, while scoreboard delivery continues.
