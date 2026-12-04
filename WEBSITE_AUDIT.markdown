# i-VANTAGE Website Audit and Remediation

**Audit date:** 4 December 2026  
**Scope:** source review, local build/lint/type checks, and isolated automated tests.  
**Status:** Source-level P1 and code-addressable P2/P3 fixes are implemented and verified locally. Production deployment, database correction, and device-level visual review remain open.

## Scope and limits

The workspace already contained 98 modified or untracked paths when the audit began, so findings describe the current workspace snapshot and cannot be attributed to a clean commit baseline. The source review counted 281 Express handler declarations and form markers in 45 client files. Public form flows were traced to their server handlers and data models. This is not a click-through of every admin/vendor screen.

No production URL, production database access, VIKI service access, CRM receiver, or mail provider credentials were supplied. No production form was submitted and no production data was read or changed. Data persistence findings below are based on source and isolated tests. Performance instrumentation is now present, but no real-user performance baseline can be reported until deployed traffic is measured.

## Remediation summary

| Priority | Finding | Change and status |
|---|---|---|
| P1 | Next production build rejected a custom page export and a synchronous Next 16 route `params` type. | Removed the non-framework export from the vendor page and switched the consultant detail page to `useParams`. Type check and production build pass. |
| P1 | Client lint gate reported 17 errors: 15 state-in-effect violations and 2 render-purity violations. | Reworked affected data loads, derived state, pagination/filter resets, and ID generation. Client lint passes. |
| P2 | VIKI proxy had no body cap, message cap, request throttle, or upstream timeout. | Added 16 KB request and 64 KB upstream response caps, 2,000-character messages, 128-character session IDs, 30 requests per 15 minutes per IP, a 25-second timeout, and bounded response fields. Five route tests pass. The limiter is process-local; see residual risks. |
| P2 | API server could start and return success without MongoDB. | Startup now fails if MongoDB is missing or unavailable. `/health/live` and `/health/ready` report process liveness and database readiness separately. |
| P2 | Global API rate limiting used two sequential Mongo operations per request. | Replaced delete-then-increment with a single atomic update pipeline that resets expired counters. Targeted expiry and persistence tests pass. |
| P2 | Server overrode the host DNS resolver with public resolvers. | Removed the hard-coded DNS override so deployment DNS policy is respected. |
| P3 | No Core Web Vitals reporting existed. | Added `useReportWebVitals` reporting to the existing GTM `dataLayer`, with metric values, rating, navigation type, and pathname only (no query string). A GTM event tag and deployed baseline still need verification. |
| P3 | The homepage hero had hover lift but no depth cue. | Added a subtle desktop-only 3D tilt to the workspace showcase and restrained touch feedback; reduced-motion users receive no transform animation. |

## Local checks

| Check | Result |
|---|---|
| `npm run guardrail` | Passed. |
| `npm --prefix client test` | Passed: 5 VIKI proxy tests. |
| `npm --prefix client run lint -- --quiet` | Passed with no lint errors. |
| `npx tsc -p client/tsconfig.json --noEmit` | Passed. |
| `npm --prefix client run build -- --webpack` | Passed after all changes: webpack compile, TypeScript validation, and 94 static routes. The Next middleware deprecation warning remains. |
| `npm --prefix server run lint` | Passed with 0 errors and 27 existing warnings. |
| `npm --prefix server test -- --pool=threads --maxWorkers=1` | Passed: 17 test files, 141 tests, including persisted rate counters and expired-window reset. |

PowerShell's `npm.ps1` wrapper prints an `Access is denied` warning while checking its shim, but each recorded script result is based on the child command's exit code.

## P1 details

The vendor services page had exported `inferServiceUnit` from `page.tsx`, which Next App Router does not allow. The consultant lead detail route typed `params` as a plain object even though the installed Next 16 convention is asynchronous. The page now reads its id with `useParams`.

The lint cleanup removed synchronous state copies from effects where state could be derived, moved resets into filter/page-size actions, made initial data loads cancellable, and moved generated IDs out of render-time code. The fixes are in the original affected pages/components; no lint rule was disabled.

## P2 details and remaining behavior

### VIKI proxy

The `/viki` Next route validates JSON, bounds incoming and outgoing streams, truncates response fields, limits request volume, and maps upstream failures/timeouts to 502/504. Chat content is still forwarded to the configured external VIKI service; the site does not create a Mongo chat record or lead from a conversation. The external service's retention policy was not available to inspect.

### Database readiness and API throttling

The Express process now starts schedulers and listens only after MongoDB connects. `/health/live` intentionally reports process health independently; `/health/ready` returns 503 while Mongoose is disconnected. Mongo-backed counters now use one atomic pipeline update. The pipeline requires Mongoose's `updatePipeline` option; the focused tests cover persisted counters and expired-window reset.

### Public form persistence

These paths reach durable Mongo-backed writes in source. Production records and external delivery were not verified.

| Visitor flow | Client endpoint | Server persistence path | Audit status |
|---|---|---|---|
| Home tour/contact and List Your Space | `POST /api/v1/leads` | `Lead.create`; notification, email, and CRM dispatch are separate side effects. | Durable lead path found; verify in staging. List Your Space currently creates a lead, not a property/listing or partner application. |
| Coworking listing enquiry | `POST /api/v1/marketplace-leads` | Validated enquiry and listing assignment/routing service. | Durable path found; routing is covered by backend tests. |
| i-VC join application | `POST /api/v1/consultants/applications/start` | `ConsultantApplication` draft/start; later completion requires email verification and submit. | Durable application path found; full email/live flow unverified. |
| Professional consultation enquiry | `POST /api/v1/professionals/:slug/enquiries` | `ProfessionalEnquiry`, event log, and daily stats. | Durable path found; live notification delivery unverified. |
| Newsletter | `POST /api/v1/newsletter/subscribe` | `Subscriber` create/update; welcome/team mail is separate. | Durable subscriber path found; delivery can fail after persistence. |
| VIKI conversation | `POST /viki` | External VIKI endpoint; no local Mongo write. | External retention unknown. |

For leads and newsletter subscriptions, database persistence and email/CRM delivery are separate outcomes. A successful API response does not prove every notification or external integration delivered.

## Performance and UI verification still needed

The new Web Vitals reporter feeds `web_vital` events to `window.dataLayer`. The repo cannot confirm that GTM has a matching collection tag or that consent settings allow the event. After deployment, verify event receipt and collect LCP, INP, and CLS at the 75th percentile, split by mobile and desktop. Good targets are LCP <= 2.5 s, INP <= 200 ms, and CLS <= 0.1.

No Lighthouse, CrUX, API p50/p95, Mongo load, frame-rate, or low-end phone measurement is available without a staging URL or deployed analytics. The public asset directory is about 8.9 MB across 25 files; four consultant PNG originals are about 1.5–1.7 MB each, but `next/image` output and transfer sizes must be measured in deployment before treating them as a bottleneck. The site already has reduced-motion CSS; the remaining animation-heavy routes need browser/device profiling.

## Residual risks and follow-up

- The VIKI limiter is in-memory per warm Next.js process. It limits ordinary bursts, but counters are not shared across serverless instances and reset on process restart. If VIKI abuse/cost protection must hold across instances, apply a deployment-level WAF limit or add a shared limiter using already-approved infrastructure.
- `TRUST_PROXY_HOPS` defaults to `1`; verify the actual production proxy chain before relying on IP-keyed limits.
- No controlled staging smoke has verified each frontend form against the deployed database, mail, CRM, or Cloudinary account. The full form inventory includes authentication, consultant, professional, vendor, admin, team, listing, lead, and document-generation flows.
- Confirm the intended List Your Space workflow: current behavior records a sales lead; it does not start property/partner onboarding. This is a product workflow decision, so it was left intact.
- The existing backend lint warnings (27) are non-blocking cleanup findings outside the failing-gate fix.
- A Mongoose `new` option deprecation warning appears in other test code paths; the rate-counter change already uses `returnDocument: "after"`.

## UI and motion audit

This pass reviewed shared UI patterns across the public pages, coworking/search cards, services, professional and consultant directories, team cards, login flows, admin/vendor/consultant dashboards, dialogs, and VIKI. Fourteen representative routes returned HTTP 200 from the local production build: `/`, `/about`, `/services`, `/spaces`, `/consultants`, `/professionals`, `/our-team`, `/contact`, `/list-your-space`, `/login`, `/admin/login`, `/consultants/login`, `/professional/login`, and `/vendor/login`. I also checked read-only page text from the public domain declared in the app metadata.

The browser surface is unavailable in this session (`Computer Use` native pipe could not connect and the in-app browser was unavailable), so this is a source, route-response, and crawled-text review, not screenshot or viewport verification. Mobile clipping, visual balance, tap targets, and actual animation smoothness still need real browser/device review before treating them as confirmed defects.

### What is already working well

- Reduced-motion support exists globally, in the auth switcher, VIKI, and team cards. The app also configures Framer Motion to follow the user's reduced-motion preference.
- The team directory has a clear signature interaction: hanging 3D cards flip from explicit buttons, return focus after a flip, support Escape, and stop swaying on smaller screens.
- Shared dialogs use short fades/scales and drawers use a short slide. The public navigation has a spring active indicator and the mobile menu staggers its items.
- Loading skeletons and visible retry/empty states already exist in the team directory and several data-heavy areas.

### Prioritized UI findings and recommendations

| Priority | Area | Source finding | Recommended direction |
|---|---|---|---|
| P1 | Live/local content and navigation drift | The [public homepage](https://i-vantage.in/) contains the literal Finance Desk description `update description`. Its crawled main navigation does not include `Our Team`, while the current workspace navigation does. The homepage text extraction also returns the service-desk block twice; this may be responsive duplicate markup, so verify visibility at desktop and mobile widths. | Correct the catalogue description in its data source and deploy/confirm the intended navigation build. Check whether the two copies are both visible before removing markup. |
| P1 | Motion density on the public shell/home | Contact buttons scale and animate their shadows every 2 seconds (`globals.css`); the home hero, CTA section, and location controls also run pulsing glows, a gradient headline, floating badges, and sparkles. Several of these loops are visible together above the fold. | Keep one restrained ambient motion per screen. Make the call/WhatsApp buttons static after a single arrival cue; reserve repeating motion for an active state such as loading or an unread message. Prefer transform/opacity over animating shadows or blur. |
| P1 | VIKI teaser timing | `VikiBot.tsx` schedules its first suggestion after 4 seconds, may reappear after 5 minutes, and rotates its prompt every minute. | Let the visitor open VIKI first, or delay the first prompt until meaningful engagement (for example, scroll or an explicit launcher hover/focus). If retained, show it once per session and respect dismissal for the rest of that session. Keep the active “thinking” animation while a reply is actually loading. |
| P2 | Team 3D motion | Desktop team cards sway continuously for 8 seconds per cycle and flip over 680 ms. This is distinctive and should remain the signature 3D moment, but every visible card currently moves at once. | Keep the hanging effect subtle; pause sway for off-screen cards and while a card is focused/flipping. Consider a 400–480 ms flip. Keep the current stable stacked mobile presentation and reduced-motion behavior. |
| P2 | Motion consistency | Motion currently ranges from 140 ms VIKI input transitions to 680 ms team flips, with several easing curves and utility classes. There is no single documented motion scale, although reduced-motion handling is broad. | Define a small shared scale: roughly 120–180 ms for control feedback, 180–280 ms for menus/dialogs, and 350–480 ms for the team 3D flip. Use one easing family and avoid adding scroll-reveal animation to every section/card. |
| P2 | Mobile dialogs and long forms | The shared `Modal` is centered with a 90dvh max height and internal scrolling; other form modals use rounded top edges. This creates mixed mobile interaction patterns, especially for longer forms. | Use a bottom sheet for short selection/action dialogs and a nearly full-height sheet with pinned header/footer for long forms. Preserve the current desktop centered dialog and apply mobile safe-area padding. Verify against the existing long team-profile editor before extending the pattern. |
| P2 | Keyboard focus feedback | `NavLinks` animates its active underline and hover label but does not define a component-level `focus-visible` ring. Some buttons/forms do define focus rings, so keyboard feedback is inconsistent by component. | Give links, card actions, and icon-only controls a consistent high-contrast focus-visible ring. Keep focus motion limited to color/underline so the page does not shift while tabbing. |
| P3 | Page entry and result updates | Dialogs and menus animate, but there is no consistent, targeted page/section entrance pattern across the public landing pages. | Add a restrained one-time entrance only to the first-screen headline, primary action, and showcase. For search/filter results, use a very short fade when the result set changes; avoid animating every result row or the full page on navigation. |

### Suggested implementation order

1. Correct homepage catalogue text and check the live/local navigation difference.
2. Reduce permanent motion and decide whether the VIKI teaser should appear automatically.
3. Standardize mobile dialog/sheet treatment and keyboard focus feedback.
4. Polish the team card sway/flip timing and add small, targeted entrances to the home and search results.

### UI audit implementation status (4 December 2026)

| Area | Implemented | Remaining work |
|---|---|---|
| Finance Desk placeholder and homepage ticker | The public categories API and homepage presentation replace empty or generic “update description” text with finance-specific or general business-support copy. The duplicate ticker set is hidden from assistive technology; the ticker runs more slowly, pauses on hover/focus, and becomes manually scrollable for reduced-motion users. | The Mongo category record itself was not changed. Update the saved description in the category admin once database access is available. Deploy the API and client changes to affect production. |
| Homepage and contact motion | Removed repeating call/WhatsApp pulses, navbar contact pings, homepage glows, flowing headline gradients, floating hero badges, and decorative status pulses. Kept hover feedback and a single hero entrance. | The live page needs a deployment before comparing production behavior. |
| VIKI launcher | Removed the unsolicited teaser, rotation, unread dot, and cooldown timer. The first launcher click opens the chat. Escape closes it; Tab stays inside the open panel; closing returns focus to the launcher. Loading feedback remains active only while VIKI is responding. | Verify the actual VIKI service and visual placement in a deployed browser. |
| Team cards | Kept the hanging 3D card style, reduced sway to ±0.35°, pause sway while off-screen/hovered/focused, and shortened the flip to 460 ms. Existing mobile and reduced-motion behavior remains. | Check the cards at actual phone/tablet widths; no screenshot-capable browser was available in this session. |
| Contact page entrance | Added a center-spine book opening on desktop: after a 160 ms lead-in, both halves rotate outward together from one start angle to one end angle over 1.4 seconds. There are no intermediate stops or bounce. The stacked mobile entrance is also synchronized; reduced-motion disables both effects. | Confirm timing and perspective on real desktop/mobile browsers. |
| Mobile dialogs and keyboard focus | Shared Radix modals now use a bottom sheet on phones with a pinned heading, safe-area body padding, and desktop centering. Drawer/modal close controls, public navigation links, service/category cards, and professional cards now have visible keyboard focus. | Long-form actions remain in the scrollable body rather than a separately pinned footer. Confirm the long team editor and forms on a real mobile browser. |
| Page/result motion | Added a one-time first-screen hero entrance and a short 180 ms fade for professional search results. | Capture real-device layout and motion before making further changes. |

### Verification after UI implementation

| Check | Result |
|---|---|
| `npm.cmd --prefix client run lint -- --quiet` | Passed. |
| `npx.cmd tsc -p client/tsconfig.json --noEmit` | Passed. |
| `npm.cmd --prefix client test` | Passed: 5 tests. The existing Node module-type warning remains. |
| `npm.cmd --prefix client run build -- --webpack` | Passed: optimized build and 94 static pages. The Next middleware deprecation warning remains. |
| Browser screenshot / device viewport review | Not available in this session; the computer-use browser/native connection was unavailable during the audit. |

## Suggested staging verification order

1. Verify `/health/live` and `/health/ready` with Mongo connected and disconnected.
2. Verify the VIKI 429/timeout behavior behind the actual proxy and confirm its GTM/VIKI configuration; check whether the deployment needs an edge-level shared limit.
3. Submit synthetic data through each public form, verify the returned reference and expected admin/database record, then verify email/CRM delivery separately.
4. Run Lighthouse on the home page, coworking search/detail, consultants directory/profile, and key onboarding form on mobile and desktop. Capture p75 Core Web Vitals and API p50/p95 before choosing further performance work.
5. Profile mobile navigation, login dropdown, enquiry modal, team cards, and continuous animations with reduced motion both enabled and disabled.
