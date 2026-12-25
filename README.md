# Krikbuzz Live

Krikbuzz Live is a cricket match centre for the India AI Open Round 2 challenge. Open the India–Australia simulation to follow the current score and commentary. Fan accounts unlock over predictions, moderated chat, and Gemini answers based on stored match facts.

## Stack

React and Vite serve the TypeScript frontend. Netlify Server hosts Express and native WebSockets. Drizzle uses Netlify Database, a managed PostgreSQL service. Gemini uses Netlify AI Gateway. Redis can provide cross-instance pub/sub and a distributed chat rate limit.

## Local development

Use Node.js 24 and a Netlify CLI linked to this project.

```bash
npm ci
netlify dev --port 8889
```

Open http://localhost:8889. Use the linked development database for isolated local work. If using a custom development Postgres URL, set `DATABASE_URL` in a local environment file and apply the SQL migrations under `netlify/database/migrations/` in directory order before starting the app. Netlify applies those migrations when it deploys the linked project. Use a separate Redis namespace or instance when testing alongside production.

Netlify injects the Gemini credentials on deploy. For local AI calls, a locally supplied `GEMINI_API_KEY` can be used with the official SDK. See [.env.example](.env.example) for configuration names.

## Administration

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` as server-only variables before deploying if you need a bootstrapped admin account. A startup hook creates the account with a bcrypt hash when the password has at least 10 characters and fits within bcrypt’s 72-byte limit. Invalid bootstrap configuration logs a warning and skips account creation. Fan signup reserves the configured administrator email. An existing fan account cannot gain the role by matching the configured email. Changing the environment password does not rotate an already provisioned account. Rotate an existing account through a controlled database operation that updates its password hash. Redeploy after server environment changes.

The demo is enabled by default and generates balls while at least one viewer has an open match WebSocket. It resumes from PostgreSQL when viewers return. Closing the last connection allows the server to scale down.

## Verification

```bash
npm test
KRIKBUZZ_TEST_URL=https://your-deploy.netlify.app npm test
```

Run the deployed tests against a disposable project or test database. They create fan accounts, picks, and chat records. See [testing](docs/testing.md), [deployment](docs/deployment.md), and the [walkthrough](docs/walkthrough.md).
