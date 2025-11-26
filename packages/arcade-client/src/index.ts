import {
  Invoice,
  Settlement,
  TokenPayload,
} from "@bitcoin-adventure/arcade-core";

type FetchLike = typeof fetch;

export interface ArcadeClientOptions {
  baseUrl: string;
  fetchImpl?: FetchLike;
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  paths?: {
    createInvoice?: string;
    checkSettlement?: string;
  };
}

export interface InvoiceRequest {
  quantity?: number;
  memo?: string;
  metadata?: Record<string, unknown>;
}

export interface InvoiceResponse extends Invoice {
  amountSats: number;
}

export interface SettlementResponse extends Settlement {
  token?: string;
}

export class ArcadeClient {
  private baseUrl: string;
  private fetchImpl: FetchLike;
  private storage?: ArcadeClientOptions["storage"];
  private paths: { createInvoice: string; checkSettlement: string };
  private tokenKey = "arcade_token";

  constructor(options: ArcadeClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.storage = options.storage;
    this.paths = {
      createInvoice: options.paths?.createInvoice ?? "/arcade/invoice",
      checkSettlement: options.paths?.checkSettlement ?? "/arcade/settlement",
    };
  }

  async requestInvoice(body: InvoiceRequest = {}): Promise<InvoiceResponse> {
    const res = await this.fetchImpl(
      `${this.baseUrl}${this.paths.createInvoice}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }
    );

    if (!res.ok) {
      throw new Error(`Invoice request failed: ${res.status}`);
    }

    return (await res.json()) as InvoiceResponse;
  }

  async checkSettlement(
    paymentHash: string
  ): Promise<SettlementResponse> {
    const res = await this.fetchImpl(
      `${this.baseUrl}${this.paths.checkSettlement}?paymentHash=${encodeURIComponent(
        paymentHash
      )}`
    );

    if (!res.ok) {
      throw new Error(`Settlement check failed: ${res.status}`);
    }

    const data = (await res.json()) as SettlementResponse;
    if (data.token && this.storage) {
      this.storage.setItem(this.tokenKey, data.token);
    }

    return data;
  }

  async pollUntilPaid(
    paymentHash: string,
    opts: { intervalMs?: number; timeoutMs?: number } = {}
  ): Promise<SettlementResponse> {
    const interval = opts.intervalMs ?? 2000;
    const timeout = opts.timeoutMs ?? 60_000;
    const start = Date.now();

    while (true) {
      if (Date.now() - start > timeout) {
        throw new Error("Settlement polling timed out");
      }

      const settlement = await this.checkSettlement(paymentHash);
      if (settlement.paid) return settlement;
      await new Promise((resolve) => setTimeout(resolve, interval));
    }
  }

  async attemptWebLN(paymentRequest: string): Promise<void> {
    const anyWindow = window as unknown as {
      webln?: { sendPayment(pr: string): Promise<unknown>; enable?: () => Promise<void> };
    };
    if (!anyWindow.webln) {
      throw new Error("WebLN unavailable");
    }

    if (anyWindow.webln.enable) {
      await anyWindow.webln.enable();
    }
    await anyWindow.webln.sendPayment(paymentRequest);
  }

  getStoredToken(): string | undefined {
    return this.storage?.getItem(this.tokenKey) ?? undefined;
  }

  clearStoredToken(): void {
    this.storage?.removeItem(this.tokenKey);
  }

  async fetchWithToken(input: RequestInfo, init: RequestInit = {}): Promise<Response> {
    const token =
      (init.headers as Record<string, string> | undefined)?.Authorization?.replace(
        "Bearer ",
        ""
      ) || this.getStoredToken();

    const headers = new Headers(init.headers);
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    return this.fetchImpl(input as Request, { ...init, headers });
  }
}

export type { TokenPayload } from "@bitcoin-adventure/arcade-core";
