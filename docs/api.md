# API

Requests use JSON. Private routes require `Authorization: Bearer <token>`. Errors include an `error` string. IDs used in match endpoints are match slugs.

| Method and path | Purpose |
| --- | --- |
| GET /api/health | HTTP liveness |
| POST /api/auth/signup | Create fan and issue token from name, email, and password |
| POST /api/auth/login | Issue token from email and password |
| GET /api/auth/me | Retrieve current authenticated profile |
| GET /api/matches | List fixtures |
| GET /api/matches/:id | Scorecard, recent balls, and prediction window |
| GET /api/matches/:id/balls?since=0 | Retrieve stored ball events after a cursor |
| GET /api/matches/:id/predictions | Retrieve the signed-in fan’s picks |
| POST /api/matches/:id/predictions | Submit innings, over, and one of 0-5, 6-10, or 11+ |
| GET /api/matches/:id/leaderboard | Rank users by recorded results |
| GET /api/matches/:id/chat | Retrieve recent approved match chat |
| POST /api/matches/:id/chat | Moderate a message and publish it if approved |
| POST /api/matches/:id/ask | Return an answer to a question about stored data |
| POST /api/matches/:id/simulate | Generate a delivery as an administrator |
| GET /api/admin | Read administrative activity and counts |
| PATCH /api/admin/simulator | Set the demo simulator’s enabled flag |

Open `/ws?matchId=demo&since=SEQ` to receive ordered `ball` JSON messages and separate `chat`, `commentary`, and `match_status` messages. The cursor tracks balls only. After disconnection, get chat history and scorecard again to recover non-ball activity. The socket exposes public match reads. All fan writes use the authenticated HTTP API.
