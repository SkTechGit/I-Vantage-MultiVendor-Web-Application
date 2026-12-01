# i-VANTAGE Backend Rules

1. **Architecture**: Follow feature-folder organization inside `server/src/modules/<feature>/` (`*.model.js`, `*.service.js`, `*.controller.js`, `*.routes.js`, `*.validation.js`).
2. **NO OTP / SMS / WhatsApp API**: Email verification uses single-use signed tokens (hashed at rest, 24h TTL) via Nodemailer ONLY. Never add OTP, SMS, or WhatsApp providers.
3. **NO Redis / BullMQ / Outbox Worker**: Reuse `server/src/modules/realtime/realtime.hub.js` as-is (`broadcastToUser`, `broadcastToRoles`, `getEventsSince`) and persist notifications + `EmailDispatchLog` idempotently in MongoDB. Scaling trigger: only introduce Redis pub/sub when horizontally scaling to a 2nd API instance.
4. **Consultant Identity & Isolation**: Role `"consultant"` uses `iv_ivc_token` and `iv_ivc_refresh` cookies ONLY. Every consultant endpoint must derive ownership via `scopedToConsultant(req)` (injecting `req.user._id` from the verified token — never trusting `req.body.consultantId` or query overrides).
5. **Leave `/professionals` Untouched**: Never share collections, routes, or business logic between `/professionals` and i-VC (`/consultants`).
6. **Input Validation & Security**: Never spread `req.body` or `Object.assign(doc, data)` directly onto Mongoose documents; validate through Zod `.strip()` schemas. Always escape user input with `escapeRegex` before building Mongo `$regex` queries. Never expose private partner emails/phones in public DTOs or public SSE broadcasts.
7. **Auditability & Transactions**: Wrap multi-collection state mutations in Mongoose sessions (`mongo-memory-server` replica set in tests) and call `recordAuditLog(...)` synchronously inside the transaction where auditability is required.
