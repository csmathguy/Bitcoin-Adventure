import { Request, Response, NextFunction, RequestHandler } from "express";
import {
  ArcadeError,
  Invoice,
  PaymentAdapter,
  PricingPolicy,
  Settlement,
  TokenPayload,
  TokenSigner,
  calculatePriceSats,
  createHmacTokenSigner,
} from "@bitcoin-adventure/arcade-core";

export interface InvoiceRequestBody {
  quantity?: number;
  memo?: string;
  metadata?: Record<string, unknown>;
}

export interface ArcadeServerOptions {
  adapter: PaymentAdapter;
  tokenSigner: TokenSigner;
  policy: PricingPolicy;
  tokenTtlSeconds?: number;
}

export interface CreateInvoiceResponse extends Invoice {
  amountSats: number;
}

export interface SettlementResponse extends Settlement {
  token?: string;
}

export const createArcadeServer = (options: ArcadeServerOptions) => {
  const tokenTtlSeconds = options.tokenTtlSeconds ?? 3600;

  const createInvoiceHandler: RequestHandler = async (
    req: Request<unknown, unknown, InvoiceRequestBody>,
    res: Response
  ) => {
    try {
      const quantity = Number(req.body?.quantity ?? 1);
      const amountSats = calculatePriceSats(options.policy, quantity);

      const invoice = await options.adapter.createInvoice({
        amountSats,
        memo: req.body?.memo,
        metadata: req.body?.metadata,
      });

      const payload: CreateInvoiceResponse = {
        ...invoice,
        amountSats,
      };

      res.json(payload);
    } catch (error) {
      console.error("createInvoice error", error);
      res.status(500).json({ error: "Failed to create invoice" });
    }
  };

  const checkSettlementHandler: RequestHandler = async (
    req: Request,
    res: Response
  ) => {
    const paymentHash = (req.query.paymentHash ||
      req.body?.paymentHash) as string | undefined;

    if (!paymentHash) {
      res.status(400).json({ error: "paymentHash is required" });
      return;
    }

    try {
      const settlement = await options.adapter.checkSettlement(paymentHash);
      if (!settlement.paid) {
        res.json(settlement);
        return;
      }

      const tokenPayload: TokenPayload = {
        paymentHash,
        amountSats: settlement.amountReceived ?? 0,
        policy: options.policy,
      };

      const token = await options.tokenSigner.sign(
        tokenPayload,
        tokenTtlSeconds
      );

      const response: SettlementResponse = {
        ...settlement,
        token,
      };

      res.json(response);
    } catch (error) {
      console.error("checkSettlement error", error);
      res.status(500).json({ error: "Failed to check settlement" });
    }
  };

  const requireToken =
    (): RequestHandler =>
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const header = req.headers.authorization;
        const token =
          (header && header.startsWith("Bearer ")
            ? header.slice("Bearer ".length)
            : undefined) ||
          (req.headers["x-arcade-token"] as string | undefined);

        if (!token) {
          res.status(401).json({ error: "Missing token" });
          return;
        }

        const payload = await options.tokenSigner.verify(token);
        (req as Request & { arcadeToken?: TokenPayload }).arcadeToken =
          payload;
        next();
      } catch (error) {
        console.error("Token validation failed", error);
        res.status(401).json({ error: "Invalid token" });
      }
    };

  return {
    routes: {
      createInvoiceHandler,
      checkSettlementHandler,
    },
    middleware: {
      requireToken,
    },
  };
};

interface MockInvoiceState extends Invoice {
  paid: boolean;
  amountSats: number;
}

export interface MockAdapterOptions {
  autoSettleMs?: number;
}

export class MockAdapter implements PaymentAdapter {
  private invoices = new Map<string, MockInvoiceState>();
  private autoSettleMs: number;

  constructor(opts?: MockAdapterOptions) {
    this.autoSettleMs = opts?.autoSettleMs ?? 1000;
  }

  async createInvoice(intent: {
    amountSats: number;
    memo?: string | undefined;
    metadata?: Record<string, unknown> | undefined;
  }): Promise<Invoice> {
    const paymentHash = `mock_${Math.random().toString(36).slice(2)}`;
    const invoice: Invoice = {
      paymentHash,
      paymentRequest: `ln_mock_${intent.amountSats}`,
      expiresAt: Date.now() + 15 * 60 * 1000,
    };

    this.invoices.set(paymentHash, {
      ...invoice,
      paid: false,
      amountSats: intent.amountSats,
    });

    if (this.autoSettleMs >= 0) {
      setTimeout(() => {
        const current = this.invoices.get(paymentHash);
        if (current) {
          this.invoices.set(paymentHash, { ...current, paid: true });
        }
      }, this.autoSettleMs);
    }

    return invoice;
  }

  async checkSettlement(paymentHash: string): Promise<Settlement> {
    const invoice = this.invoices.get(paymentHash);
    if (!invoice) {
      throw new ArcadeError("Unknown payment hash");
    }

    return {
      paid: invoice.paid,
      settledAt: invoice.paid ? Date.now() : undefined,
      amountReceived: invoice.paid ? invoice.amountSats : undefined,
      paymentHash: invoice.paymentHash,
    };
  }
}

export const createDefaultSigner = (secret?: string): TokenSigner =>
  createHmacTokenSigner(secret ?? "change-me");
