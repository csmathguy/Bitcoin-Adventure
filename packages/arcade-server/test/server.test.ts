import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import {
  createArcadeServer,
  createDefaultSigner,
  MockAdapter,
} from "../src/index.ts";
import { PricingPolicy } from "@bitcoin-adventure/arcade-core";

const policy: PricingPolicy = { kind: "per_play", priceSats: 50 };

const buildApp = () => {
  const arcade = createArcadeServer({
    adapter: new MockAdapter({ autoSettleMs: 0 }),
    tokenSigner: createDefaultSigner("test-secret"),
    policy,
    tokenTtlSeconds: 60,
  });

  const app = express();
  app.use(express.json());
  app.post("/arcade/invoice", arcade.routes.createInvoiceHandler);
  app.get("/arcade/settlement", arcade.routes.checkSettlementHandler);
  app.get("/protected/play", arcade.middleware.requireToken(), (_req, res) => {
    res.json({ ok: true });
  });
  return app;
};

describe("arcade-server mock flow", () => {
  it("creates an invoice", async () => {
    const app = buildApp();
    const res = await request(app).post("/arcade/invoice").send({});

    expect(res.status).toBe(200);
    expect(res.body.paymentHash).toBeTruthy();
    expect(res.body.amountSats).toBe(50);
    expect(res.body.paymentRequest).toContain("ln_mock_");
  });

  it("settles and returns a token", async () => {
    const app = buildApp();
    const invoiceRes = await request(app).post("/arcade/invoice").send({});
    const hash = invoiceRes.body.paymentHash;

    const settleRes = await request(app)
      .get("/arcade/settlement")
      .query({ paymentHash: hash });

    expect(settleRes.status).toBe(200);
    expect(settleRes.body.paid).toBe(true);
    expect(settleRes.body.token).toBeTruthy();
  });

  it("requires a token for protected routes", async () => {
    const app = buildApp();
    const invoiceRes = await request(app).post("/arcade/invoice").send({});
    const hash = invoiceRes.body.paymentHash;
    const { body: settlement } = await request(app)
      .get("/arcade/settlement")
      .query({ paymentHash: hash });

    const noAuth = await request(app).get("/protected/play");
    expect(noAuth.status).toBe(401);

    const authed = await request(app)
      .get("/protected/play")
      .set("Authorization", `Bearer ${settlement.token}`);

    expect(authed.status).toBe(200);
    expect(authed.body.ok).toBe(true);
  });
});
