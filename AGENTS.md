# Guidance for future contributors/agents

Project shape
- Monorepo with npm workspaces: `packages/` (core/server/client), `examples/` (Express mock + UI).
- TypeScript everywhere; tsconfig.base uses Node16 module resolution.
- Mock flow only; no real Lightning backend is wired yet.

How to run locally
- Install deps: `npm install`
- Typecheck all packages: `npm run tsc`
- Tests: `npm test --workspaces` (core + server Vitest suites; client/example have placeholder scripts)
- Build bundles: `npm run build --workspaces`
- Mock server + UI: set a free port (PowerShell) `$env:PORT=4001` then `npm run dev --workspace @bitcoin-adventure/example-express-paywall` → open `http://localhost:4001/`

Ports and conflicts
- Default dev port is 4000; override with `PORT` to avoid `EADDRINUSE`.

Package notes
- `@bitcoin-adventure/arcade-core`: pricing policies, token signer (HS256 via jose), shared types/errors.
- `@bitcoin-adventure/arcade-server`: Express handlers + middleware, MockAdapter (auto-settles), default signer helper.
- `@bitcoin-adventure/arcade-client`: browser/Node helper for invoice→settlement→token; tests not written yet.
- `examples/express-paywall`: demo server + guided UI in `public/index.html` explaining each step.

CI
- `.github/workflows/typecheck.yml` runs `npm run tsc` on PRs.
- `.github/workflows/test.yml` runs `npm test --workspaces` on PRs.

Conventions / cautions
- Keep tsconfig per-package aligned with base; `noEmit` is set for typecheck configs.
- Mock adapter auto-settles; when adding real adapters, avoid breaking tests by keeping MockAdapter untouched.
- Use `npm run tsc:packages` if you need to typecheck packages individually.
- Prefer Node ESM for packages; the example server currently uses CJS-friendly ts-node.
