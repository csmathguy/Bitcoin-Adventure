import express from "express";
import {
  createArcadeServer,
  MockAdapter,
  createDefaultSigner,
} from "@bitcoin-adventure/arcade-server";
import { PricingPolicy } from "@bitcoin-adventure/arcade-core";
import path from "node:path";

const app = express();
app.use(express.json());

const policy: PricingPolicy = { kind: "per_play", priceSats: 50 };

const arcade = createArcadeServer({
  adapter: new MockAdapter({ autoSettleMs: 1500 }),
  tokenSigner: createDefaultSigner(),
  policy,
  tokenTtlSeconds: 600,
});

app.post("/arcade/invoice", arcade.routes.createInvoiceHandler);
app.get("/arcade/settlement", arcade.routes.checkSettlementHandler);

const publicDir = path.join(__dirname, "..", "public");
app.use(express.static(publicDir));

app.get("/protected/play", arcade.middleware.requireToken(), (_req, res) => {
  res.json({
    message: "You paid to play! (mock flow)",
    at: new Date().toISOString(),
  });
});

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`Arcade mock server running on http://localhost:${port}`);
  console.log(`UI: http://localhost:${port}/`);
  console.log(`POST /arcade/invoice -> get payment request`);
  console.log(`GET  /arcade/settlement?paymentHash=... -> get token`);
});
