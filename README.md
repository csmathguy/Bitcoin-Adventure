# Lightning Arcade SDK (work in progress)

Reusable library + samples to gate arcade-style web apps behind Lightning payments.

## Packages
- `@bitcoin-adventure/arcade-core`: shared types, pricing helpers, token signer (JWT via jose).
- `@bitcoin-adventure/arcade-server`: Express-friendly toolkit; invoice/settlement routes, token middleware, mock payment adapter.
- `@bitcoin-adventure/arcade-client`: browser helpers (WebLN-first, QR/poll fallback) to obtain and reuse play tokens.
- `examples/express-paywall`: minimal Express server using the mock adapter.

## Quick start (dev)
1) Install deps (npm workspaces):
```bash
npm install
```
2) Run the mock server + guided UI:
```bash
# If port 4000 is busy, pick another: PowerShell -> $env:PORT=4001
npm run dev --workspace @bitcoin-adventure/example-express-paywall
# open http://localhost:4000 (or your PORT) to walk through the flow
```
API endpoints (used by the UI):
- POST `/arcade/invoice` -> `{ amountSats, paymentRequest, paymentHash }`
- GET `/arcade/settlement?paymentHash=...` -> `{ paid, token }`
- GET `/protected/play` with `Authorization: Bearer <token>` -> protected content

## Design snapshot
- Pricing policies: per-play, per-second, or flat. `calculatePriceSats` computes sats owed for a given quantity.
- Tokens: signed JWT containing `paymentHash`, `amountSats`, and `policy`. Default signer is HS256 via `createHmacTokenSigner`.
- Server routes: `createInvoiceHandler`, `checkSettlementHandler`; `requireToken` middleware for protected routes.
- Mock adapter: creates fake invoices and auto-settles after `autoSettleMs` (default 1.5s).
- Client: `ArcadeClient` can request invoices, poll settlement, store token, and attach it to fetch calls. WebLN helper included for browser wallets.

## Next steps
- Add real payment adapters (LNbits first, then LND/OpenNode).
- Add websocket/webhook settlement channels.
- Add “play credits” decrement + optional Redis backing.
- Ship HTML5 canvas demo + Next.js WebLN-first demo.

## Dev scripts
- Typecheck: `npm run tsc`
- Tests: `npm test --workspaces`
- Build packages: `npm run build --workspaces`
