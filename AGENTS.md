# i-VANTAGE Monorepo Agent Guidelines

See component rules in [.agents/rules/backend.md](.agents/rules/backend.md), [.agents/rules/frontend.md](.agents/rules/frontend.md), and [.agents/rules/security.md](.agents/rules/security.md), as well as [client/AGENTS.md](client/AGENTS.md).

## Key Commands
- Guardrail check: `npm run guardrail`
- Backend tests (Vitest + Supertest + MongoMemoryReplSet): `npm --prefix server test`
- Backend lint: `npm --prefix server run lint`
- Frontend checks: `npx tsc -p client/tsconfig.json --noEmit && npm --prefix client run lint && npm --prefix client run build`
- Property backfill dry-run / commit: `node server/scripts/backfill-properties.js --dry-run`
