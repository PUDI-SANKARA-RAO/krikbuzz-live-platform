# Technical walkthrough

## Opening the match centre

Load the home page and point out the match feed, scorecard and fan features. Sign up and navigate to the dashboard. Show the fan response from the auth API and demonstrate that the fan token receives 403 on simulation. The JWT identifies a user, and the API loads the current role from PostgreSQL on privileged requests.

## One delivery from generation to replay

Start at `realtime.ts` and `match.ts`. An open demo socket starts a viewer-scoped loop. The match row transaction checks the persisted deadline so overlapping servers cannot both claim the same tick. It assigns the next match sequence, locks picks, inserts the ball, and updates the innings state before committing. The unique match/sequence index also backs replay and prevents duplicate sequence inserts. Legal balls are counted as integers and only formatted as overs when displayed. A chase ends on the target, ten wickets, or 120 legal balls; a subsequent tick creates the next innings. The simulator generates basic batting outcomes, bowled dismissals, and wide, no-ball, bye and leg-bye extras.

The socket dispatcher reads committed rows with sequence greater than the minimum local cursor, pages them in order, and only sends a row to clients that still need it. Replay and live balls flow through the same read path. A commit concurrent with the last replay query is visible on the next drain, and a dropped notification cannot erase a committed delivery. Redis, when configured, can wake the other instances immediately. Slow sockets reconnect from the browser’s last processed sequence. A live connection supplies heartbeats and is released when the tab is hidden.

## Over predictions

Open Predictions during the match. A pick targets the next over that has no recorded delivery. The match row lock orders pick creation against the first delivery, even when the first delivery is illegal. The final delivery aggregates the full over from PostgreSQL and writes each result once. An innings-ending partial over is scored, and picks for an unplayed over are marked void. The leaderboard aggregates results from those persisted rows.

## Chat and AI

Show that approved chat persists and appears in both clients. Redis can reject a burst before a database call. The database also serializes chat attempts by user and enforces the rolling window, including during Redis unavailability. A structured Gemini decision determines whether the text is accepted. A blocked message gets 422 and its decision is retained for administrators. A provider outage returns 503 and no message is broadcast.

Delivery events never await Gemini. An enrichment worker claims a short database lease, asks Gemini to select wording from phrases computed for that specific ball, saves one commentary row, and emits a distinct event. If a worker stops before saving, the active viewer loop can pick up the ball after the lease expires. A Gemini failure uses a deterministic line derived from the same stored delivery. The latest completed innings has three stored fact highlights, ordered by Gemini when it is available.

Ask the Match retrieves numbers and player identities from PostgreSQL. The model selects one candidate answer by validated index, or signals that the question cannot be answered from the supplied facts. Only server-built text can reach the UI. Show a supported question alongside one about an event outside the recorded match.

## Workload and failure modes

At 100,000 viewers, socket limits, outbound fan-out, and replay reads would become bottlenecks. An always-on deployment at that scale would need dedicated fan-out capacity, bounded replay pages, edge-cached immutable sequence ranges, and separate enrichers. Moving chat, reads, and delivery generation into separately scaled workloads would reduce blast radius. Measure connection count, end-to-end latency, database pool saturation, replay volume, and Gemini quota before proposing capacity numbers.
