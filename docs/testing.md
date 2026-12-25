# Testing

`npm test` runs the pure scoring tests and skips integration tests without `KRIKBUZZ_TEST_URL`. Set the variable to a disposable deployed project to exercise auth, authorization, PostgreSQL delivery replay, prediction submission, moderated fan chat, and Gemini output. The tests attach multiple sockets and assert ordering against stored deliveries. They require an enabled demo and available Gemini quota.

Coverage still needed before competition sign-off includes production latency at 50 simultaneous sockets, coordinated replay/write testing across two instances, an executed admin provisioning/login check against the target deploy, deterministic chat rate limits under slow moderation, complete over-locking and result-scoring integration assertions, and browser accessibility and offline install checks. No competition workload or public release verification is implied by the presence of these tests.
