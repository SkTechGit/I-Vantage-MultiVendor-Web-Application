# i-VANTAGE Frontend Rules

1. **Client Guardrail (STRICT)**: Never install or import backend dependencies (`mongoose`, `express`, `nodemailer`, `cloudinary`, `jsonwebtoken`, `bcryptjs`, `mongodb`) or reference `server/` inside `client/`. Run `npm run guardrail` before finishing any client edit.
2. **Consultant Portal Isolation**: Console routes under `/consultants/dashboard/*` use `iv_ivc_token` / `iv_ivc_refresh`, send `x-portal: consultant` via `lib/axios.ts`, and carry `Cache-Control: no-store`. Public `/consultants` and `/consultants/[slug]` return `portal: "all"` and must never expose consultant login/dashboard state.
3. **Public SEO vs Console Noindex**:
   - Indexable public pages: `/consultants`, `/consultants/[slug]`, `/consultants/terms`, `/consultants/privacy`.
   - Non-indexable pages (`noindex,nofollow`): `/consultants/login`, `/consultants/register`, `/consultants/dashboard/*`.
   - `/join-as-consultant` uses an isolated route group with NO Navbar/Footer and `noindex,follow`.
4. **F-12 Preview Exemption**: Navigating from `/consultants/dashboard/*` to preview public space/consultant pages must NOT trigger Referer-based session signout.
5. **Realtime Connections**: Never send anonymous `channels=*` requests to `/api/v1/realtime/stream` or `/poll`. Public visitors request `channels=listings` (or omit when unused); portal pages pass explicit `portal`.
6. **Leave `/professionals` Untouched**: Zero shared UI/routing assumptions with `/professionals`.
