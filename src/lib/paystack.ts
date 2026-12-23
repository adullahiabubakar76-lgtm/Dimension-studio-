import crypto from "crypto";
import { getSupabaseServerClient } from "./supabaseServer.ts";
import {
  type AuthoritativeOrderSpec,
  recordPaymentStatusUpdate,
  resolveOrderSpec,
} from "./nowpayments.ts";

import { type FxRateSource, getUsdToNgnQuote } from "./fxRate.ts";

const PAYSTACK_API_ORIGIN = "https://api.paystack.co";
const DEFAULT_USD_TO_NGN_RATE = 1600;
const REFERENCE_PATTERN = /^[a-zA-Z0-9_-]{6,128}$/;
const QUOTE_LOCK_TTL_MS = 48 * 60 * 60 * 1000;
const MAX_QUOTE_LOCKS = 2000;
const FX_DRIFT_FLOOR_RATIO = 0.95;

export type PaystackCurrency = "NGN" | "USD";

export interface PaystackCurrencyConfig {
  currency: PaystackCurrency;
  usdToNgnRate: number;
  fxSource: FxRateSource;
  fxUpdatedAt: string;
}

interface LockedOrderQuote {
  currency: PaystackCurrency;
  subunits: number;
  rate: number;
  expiresAt: number;
}

// Locks exact quoted Paystack amount per reference so intraday FX moves
// never reject a customer's legitimately paid bank transfer or card charge.
const orderQuoteLocks = new Map<string, LockedOrderQuote>();

function rememberQuoteLock(reference: string, lock: Omit<LockedOrderQuote, "expiresAt">): void {
  const now = Date.now();
  if (orderQuoteLocks.size >= MAX_QUOTE_LOCKS) {
    for (const [key, val] of orderQuoteLocks.entries()) {
      if (val.expiresAt <= now) {
        orderQuoteLocks.delete(key);
      }
    }
    if (orderQuoteLocks.size >= MAX_QUOTE_LOCKS) {
      const oldestKey = orderQuoteLocks.keys().next().value;
      if (oldestKey) orderQuoteLocks.delete(oldestKey);
    }
  }
  orderQuoteLocks.set(reference, {
    ...lock,
    expiresAt: now + QUOTE_LOCK_TTL_MS,
  });
}

function getQuoteLock(reference: string): LockedOrderQuote | null {
  const entry = orderQuoteLocks.get(reference);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    orderQuoteLocks.delete(reference);
    return null;
  }
  return entry;
}

export function isPaystackConfigured(): boolean {
  const key = process.env.PAYSTACK_SECRET_KEY?.trim() || "";
  return Boolean(key);
}

export function getPaystackCurrencyConfig(): PaystackCurrencyConfig {
  const rawCurrency = (process.env.PAYSTACK_CURRENCY?.trim() || "NGN").toUpperCase();
  const currency: PaystackCurrency = rawCurrency === "USD" ? "USD" : "NGN";

  const rawRate = Number(process.env.PAYSTACK_USD_TO_NGN_RATE?.trim());
  const usdToNgnRate =
    Number.isFinite(rawRate) && rawRate > 0 ? rawRate : DEFAULT_USD_TO_NGN_RATE;

  return {
    currency,
    usdToNgnRate,
    fxSource: "static",
    fxUpdatedAt: new Date().toISOString(),
  };
}

export async function resolvePaystackCurrencyConfig(): Promise<PaystackCurrencyConfig> {
  const rawCurrency = (process.env.PAYSTACK_CURRENCY?.trim() || "NGN").toUpperCase();
  const currency: PaystackCurrency = rawCurrency === "USD" ? "USD" : "NGN";

  if (currency === "USD") {
    return {
      currency: "USD",
      usdToNgnRate: 1,
      fxSource: "static",
      fxUpdatedAt: new Date().toISOString(),
    };
  }

  const quote = await getUsdToNgnQuote();
  return {
    currency: "NGN",
    usdToNgnRate: quote.rate,
    fxSource: quote.source,
    fxUpdatedAt: quote.updatedAt,
  };
}

/**
 * Returns the Paystack transaction amount in the smallest currency unit:
 * kobo for NGN (x100) or cents for USD (x100).
 */
export function computePaystackAmountSubunits(
  amountUsd: number,
  configOverride?: Pick<PaystackCurrencyConfig, "currency" | "usdToNgnRate">
): {
  currency: PaystackCurrency;
  majorAmount: number;
  subunits: number;
  rate: number;
} {
  const cfg = configOverride || getPaystackCurrencyConfig();
  const majorAmount =
    cfg.currency === "NGN"
      ? Math.round(amountUsd * cfg.usdToNgnRate)
      : Math.round(amountUsd * 100) / 100;
  const subunits = Math.round(majorAmount * 100);
  return { currency: cfg.currency, majorAmount, subunits, rate: cfg.usdToNgnRate };
}

export async function computePaystackAmountSubunitsLive(amountUsd: number): Promise<{
  currency: PaystackCurrency;
  majorAmount: number;
  subunits: number;
  rate: number;
  fxSource: FxRateSource;
  fxUpdatedAt: string;
}> {
  const cfg = await resolvePaystackCurrencyConfig();
  const computed = computePaystackAmountSubunits(amountUsd, cfg);
  return {
    ...computed,
    fxSource: cfg.fxSource,
    fxUpdatedAt: cfg.fxUpdatedAt,
  };
}

function isAllowedPaystackCheckoutUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === "paystack.com" || host.endsWith(".paystack.com");
  } catch {
    return false;
  }
}

export function verifyPaystackWebhookSignature(
  rawBody: Buffer | undefined,
  signatureHeader: string | undefined
): boolean {
  const secret = process.env.PAYSTACK_SECRET_KEY?.trim() || "";
  if (!secret || !rawBody || rawBody.length === 0 || !signatureHeader) {
    return false;
  }

  const expectedHex = crypto
    .createHmac("sha512", secret)
    .update(rawBody)
    .digest("hex");

  const actualBuf = Buffer.from(signatureHeader.trim().toLowerCase(), "utf8");
  const expectedBuf = Buffer.from(expectedHex.toLowerCase(), "utf8");
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function isValidPaystackReference(reference: unknown): reference is string {
  return typeof reference === "string" && REFERENCE_PATTERN.test(reference);
}

export function isValidCustomerEmail(email: unknown): email is string {
  if (typeof email !== "string") return false;
  const trimmed = email.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export async function initializePaystackTransaction(params: {
  orderSpec: AuthoritativeOrderSpec;
  email: string;
  userUid?: string;
  baseUrl: string;
}): Promise<{
  orderId: string;
  reference: string;
  authorizationUrl: string;
  amount: number;
  currency: PaystackCurrency;
  fxRate: number;
  fxSource: FxRateSource;
  orderLogged: boolean;
}> {
  const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim() || "";
  if (!secretKey) {
    throw new Error("GATEWAY_PENDING");
  }

  const safeBaseUrl = params.baseUrl.replace(/\/$/, "");
  const callbackUrl =
    process.env.PAYSTACK_CALLBACK_URL?.trim() ||
    `${safeBaseUrl}/?payment=success&provider=paystack`;

  const reference = `ps_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const { currency, majorAmount, subunits, rate, fxSource, fxUpdatedAt } =
    await computePaystackAmountSubunitsLive(params.orderSpec.amountUsd);

  const response = await fetch(`${PAYSTACK_API_ORIGIN}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: params.email.trim().toLowerCase(),
      amount: subunits,
      currency,
      reference,
      callback_url: callbackUrl,
      metadata: {
        order_id: reference,
        item_type: params.orderSpec.itemType,
        item_id: params.orderSpec.itemId,
        billing_cycle: params.orderSpec.billingCycle,
        description: params.orderSpec.description,
        amount_usd: params.orderSpec.amountUsd,
        fx_rate: rate,
        fx_source: fxSource,
        fx_updated_at: fxUpdatedAt,
        user_uid:
          params.userUid && /^[a-zA-Z0-9_-]{1,128}$/.test(params.userUid)
            ? params.userUid
            : "",
        custom_fields: [
          {
            display_name: "Order",
            variable_name: "order_description",
            value: params.orderSpec.description,
          },
        ],
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Paystack initialize failed with status ${response.status}.`);
  }

  const payload = (await response.json()) as {
    status?: boolean;
    message?: string;
    data?: {
      authorization_url?: string;
      access_code?: string;
      reference?: string;
    };
  };

  if (
    !payload?.status ||
    !payload.data ||
    !isAllowedPaystackCheckoutUrl(payload.data.authorization_url)
  ) {
    throw new Error("Paystack did not return a valid checkout URL.");
  }

  const finalReference = isValidPaystackReference(payload.data.reference)
    ? payload.data.reference
    : reference;

  rememberQuoteLock(finalReference, {
    currency,
    subunits,
    rate,
  });

  let orderLogged = false;
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const safeUid =
      params.userUid && /^[a-zA-Z0-9_-]{1,128}$/.test(params.userUid)
        ? params.userUid
        : "";
    const { error } = await supabase.from("payment_orders").insert({
      order_id: finalReference,
      user_uid: safeUid,
      item_type: params.orderSpec.itemType,
      item_id: params.orderSpec.itemId,
      billing_cycle: params.orderSpec.billingCycle,
      amount_usd: params.orderSpec.amountUsd,
      provider: "paystack",
      provider_invoice_id: (payload.data.access_code || "").slice(0, 128),
      provider_payment_status: "pending",
    });
    if (error) {
      console.error("Supabase payment_orders insert error:", error.code, error.message);
    } else {
      orderLogged = true;
    }
  }

  return {
    orderId: finalReference,
    reference: finalReference,
    authorizationUrl: payload.data.authorization_url,
    amount: majorAmount,
    currency,
    fxRate: rate,
    fxSource,
    orderLogged,
  };
}

/**
 * Validates that a confirmed Paystack charge matches the authoritative order
 * amount and currency before activating entitlements idempotently.
 */
export async function recordPaystackChargeSuccess(params: {
  reference: string;
  amountSubunits: number;
  currency: string;
  transactionId?: string | number;
}): Promise<{
  verified: boolean;
  activated: boolean;
  reason?: string;
}> {
  if (!isValidPaystackReference(params.reference)) {
    return { verified: false, activated: false, reason: "invalid_reference" };
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return { verified: false, activated: false, reason: "db_unavailable" };
  }

  const { data: order, error } = await supabase
    .from("payment_orders")
    .select("order_id, item_type, item_id, billing_cycle, amount_usd, provider, provider_payment_status")
    .eq("order_id", params.reference)
    .maybeSingle();

  if (error || !order) {
    return { verified: false, activated: false, reason: "order_not_found" };
  }

  if (order.provider && order.provider !== "paystack") {
    return { verified: false, activated: false, reason: "provider_mismatch" };
  }

  const authoritativeSpec = resolveOrderSpec(
    order.item_type,
    order.item_id,
    order.billing_cycle
  );
  if (!authoritativeSpec) {
    return { verified: false, activated: false, reason: "invalid_order_spec" };
  }

  const lockedQuote = getQuoteLock(params.reference);
  const actualCurrency = String(params.currency || "").toUpperCase();
  const actualAmount = Number(params.amountSubunits || 0);

  if (lockedQuote) {
    if (actualCurrency !== lockedQuote.currency) {
      console.error("Paystack currency mismatch:", params.reference, actualCurrency, lockedQuote.currency);
      return { verified: false, activated: false, reason: "currency_mismatch" };
    }
    if (!Number.isFinite(actualAmount) || actualAmount < lockedQuote.subunits) {
      console.error("Paystack amount mismatch (locked):", params.reference, actualAmount, lockedQuote.subunits);
      return { verified: false, activated: false, reason: "amount_mismatch" };
    }
  } else {
    const expected = await computePaystackAmountSubunitsLive(authoritativeSpec.amountUsd);
    if (actualCurrency !== expected.currency) {
      console.error("Paystack currency mismatch:", params.reference, actualCurrency, expected.currency);
      return { verified: false, activated: false, reason: "currency_mismatch" };
    }
    // Allow small intraday FX drift if the server restarted between initialize and webhook
    const minAcceptableSubunits =
      expected.currency === "NGN"
        ? Math.floor(expected.subunits * FX_DRIFT_FLOOR_RATIO)
        : expected.subunits;
    if (!Number.isFinite(actualAmount) || actualAmount < minAcceptableSubunits) {
      console.error("Paystack amount mismatch (live):", params.reference, actualAmount, minAcceptableSubunits);
      return { verified: false, activated: false, reason: "amount_mismatch" };
    }
  }

  const alreadyConfirmed =
    order.provider_payment_status === "confirmed" ||
    order.provider_payment_status === "finished";

  const activated = await recordPaymentStatusUpdate({
    orderId: params.reference,
    paymentStatus: "confirmed",
    invoiceId: params.transactionId !== undefined ? String(params.transactionId) : undefined,
  });

  return {
    verified: true,
    activated: alreadyConfirmed || activated,
  };
}

export async function verifyPaystackTransaction(reference: string): Promise<{
  status: string;
  paid: boolean;
  verified: boolean;
  orderId: string;
  reason?: string;
}> {
  if (!isValidPaystackReference(reference)) {
    throw new Error("INVALID_REFERENCE");
  }

  const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim() || "";
  if (!secretKey) {
    throw new Error("GATEWAY_PENDING");
  }

  const response = await fetch(
    `${PAYSTACK_API_ORIGIN}/transaction/verify/${encodeURIComponent(reference)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${secretKey}`,
      },
    }
  );

  if (!response.ok) {
    throw new Error(`Paystack verify failed with status ${response.status}.`);
  }

  const payload = (await response.json()) as {
    status?: boolean;
    data?: {
      id?: number | string;
      status?: string;
      reference?: string;
      amount?: number;
      currency?: string;
    };
  };

  const tx = payload?.data;
  if (!payload?.status || !tx || tx.reference !== reference) {
    return {
      status: "unverified",
      paid: false,
      verified: false,
      orderId: reference,
      reason: "reference_mismatch",
    };
  }

  const txStatus = String(tx.status || "unknown").toLowerCase();
  if (txStatus !== "success") {
    if (txStatus === "failed" || txStatus === "abandoned") {
      await recordPaymentStatusUpdate({
        orderId: reference,
        paymentStatus: txStatus,
        invoiceId: tx.id !== undefined ? String(tx.id) : undefined,
      });
    }
    return {
      status: txStatus,
      paid: false,
      verified: true,
      orderId: reference,
    };
  }

  const result = await recordPaystackChargeSuccess({
    reference,
    amountSubunits: Number(tx.amount || 0),
    currency: String(tx.currency || ""),
    transactionId: tx.id,
  });

  return {
    status: result.verified ? "confirmed" : "pending_verification",
    paid: result.verified,
    verified: result.verified,
    orderId: reference,
    reason: result.reason,
  };
}
