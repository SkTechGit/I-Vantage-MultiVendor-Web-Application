# i-VANTAGE Security Rules

1. **Internal Realtime Broadcasts (F-01)**: `POST /api/v1/realtime/broadcast` is never publicly accessible. It requires matching `x-internal-service-key` (`INTERNAL_SERVICE_KEY`) and an allowlisted internal event type.
2. **SSE & Polling Privacy (F-03)**: Unauthenticated SSE/poll clients may only subscribe to the public `listings` channel (never `*`, `leads`, `users`, `team`, `notifications`). Private notifications and lead alerts use `broadcastToUser` / `broadcastToRoles` so users only receive events targeting their userId or role.
3. **Public DTO Hygiene (F-04)**: Never leak `email`, `phone`, internal review notes, or account metadata in public listing, directory, or consultant profile APIs (unless `contactPublicApproved` is explicitly true for official company-assigned i-VC contact info).
4. **Rate Limiting & Proxy Trust (F-06)**: Configure Express `trust proxy` explicitly (`TRUST_PROXY_HOPS`). Persist rate limits in MongoDB TTL collection `rate_limits`, keyed by trusted `req.ip` and normalized phone/email where applicable.
5. **Fail-Closed CORS (F-07)**: Development preview domains (`*.vercel.app`, `*.trycloudflare.com`, `*.loca.lt`) are forbidden in `NODE_ENV=production`.
6. **File Upload Verification (F-13)**: Validate file magic bytes in memory alongside MIME types. Private KYC/document uploads go to Cloudinary `type: "authenticated"` and are retrieved exclusively via short-lived signed URLs.
