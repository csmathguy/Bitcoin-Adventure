import { SignJWT, jwtVerify } from "jose";

export type PricingPolicy =
  | { kind: "per_play"; priceSats: number }
  | { kind: "per_second"; pricePerSecond: number; minSeconds?: number }
  | { kind: "flat"; priceSats: number; durationSeconds?: number };

export interface PaymentRequestIntent {
  amountSats: number;
  memo?: string;
  metadata?: Record<string, unknown>;
}

export interface Invoice {
  paymentRequest: string;
  paymentHash: string;
  expiresAt: number;
  payLink?: string;
}

export interface Settlement {
  paid: boolean;
  settledAt?: number;
  amountReceived?: number;
  paymentHash?: string;
}

export interface PaymentAdapter {
  createInvoice(intent: PaymentRequestIntent): Promise<Invoice>;
  checkSettlement(paymentHash: string): Promise<Settlement>;
}

export interface TokenPayload {
  sub?: string;
  paymentHash: string;
  amountSats: number;
  policy: PricingPolicy;
  credits?: {
    plays?: number;
    seconds?: number;
  };
  iat?: number;
  exp?: number;
  nbf?: number;
  [key: string]: unknown;
}

export interface TokenSigner {
  sign(payload: TokenPayload, ttlSeconds: number): Promise<string>;
  verify(token: string): Promise<TokenPayload>;
}

export class ArcadeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ArcadeError";
  }
}

export const createHmacTokenSigner = (secret: string): TokenSigner => {
  const encoder = new TextEncoder();
  const secretKey = encoder.encode(secret);

  return {
    async sign(payload: TokenPayload, ttlSeconds: number): Promise<string> {
      const now = Math.floor(Date.now() / 1000);
      const jwt = await new SignJWT(payload)
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt(now)
        .setNotBefore(now)
        .setExpirationTime(now + ttlSeconds)
        .sign(secretKey);

      return jwt;
    },
    async verify(token: string): Promise<TokenPayload> {
      const result = await jwtVerify(token, secretKey, {
        algorithms: ["HS256"],
      });
      return result.payload as TokenPayload;
    },
  };
};

export const calculatePriceSats = (
  policy: PricingPolicy,
  quantity: number = 1
): number => {
  switch (policy.kind) {
    case "per_play":
      return Math.ceil(policy.priceSats * quantity);
    case "per_second": {
      const seconds = Math.max(policy.minSeconds ?? 0, quantity);
      return Math.ceil(policy.pricePerSecond * seconds);
    }
    case "flat":
      return policy.priceSats;
    default:
      throw new ArcadeError("Unknown pricing policy");
  }
};
