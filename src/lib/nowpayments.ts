import crypto from "crypto";
import { getSupabaseServerClient } from "./supabaseServer.ts";

const ALLOWED_PLANS: Record<string, { name: string; monthly: number; annual: number }> = {
  creator: { name: "Creator", monthly: 9, annual: 84 },
  pro: { name: "Pro Studio", monthly: 24, annual: 228 },
  agency: { name: "Agency", monthly: 59, annual: 564 },
};

const ALLOWED_PACKS: Record<string, { name: string; credits: number; priceUsd: number }> = {
  "pack-100": { name: "Starter Pack (100 credits)", credits: 100, priceUsd: 5 },
  "pack-350": { name: "Studio Pack (350 credits)", credits: 350, priceUsd: 15 },
  "pack-1000": { name: "Lab Pack (1,000 credits)", credits: 1000, priceUsd: 39 },
};

const ALLOWED_API_HOSTS = new Set(["api.nowpayments.io", "api-sandbox.nowpayments.io"]);

export interface AuthoritativeOrderSpec {
  itemType: "plan" | "credit_pack";
  itemId: string;
  billingCycle: "monthly" | "annual" | "one_time";
  amountUsd: number;
  description: string;
}

export function resolveOrderSpec(
  itemType: unknown,
  itemId: unknown,
  billingCycle: unknown
): AuthoritativeOrderSpec | null {
  if (typeof itemId !== "string") return null;

  if (itemType === "plan") {
    const plan = ALLOWED_PLANS[itemId];
    if (!plan) return null;
    const cycle = billingCycle === "annual" ? "annual" : "monthly";
    return {
      itemType: "plan",
      itemId,
      billingCycle: cycle,
      amountUsd: cycle === "annual" ? plan.annual : plan.monthly,
      description: `Dimension Studio ${plan.name} (${cycle})`,
    };
  }

  if (itemType === "credit_pack") {
    const pack = ALLOWED_PACKS[itemId];
    if (!pack) return null;
    return {
      itemType: "credit_pack",
      itemId,
      billingCycle: "one_time",
      amountUsd: pack.priceUsd,
      description: `Dimension Studio ${pack.name}`,
    };
  }

  return null;
}

function getSafeApiBase(): string {
  const raw = process.env.NOWPAYMENTS_API_BASE?.trim() || "https://api.nowpayments.io";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" && ALLOWED_API_HOSTS.has(parsed.hostname)) {
      return parsed.origin;
    }
  } catch {
    // Fall back to default host
  }
  return "https://api.nowpayments.io";
}

function sortObjectDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortObjectDeep);
  }
  if (value && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = sortObjectDeep((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

export function verifyNowPaymentsSignature(
  payload: unknown,
  signatureHeader: string | undefined
): boolean {
  const secret = process.env.NOWPAYMENTS_IPN_SECRET?.trim() || "";
  if (!secret || !signatureHeader || typeof signatureHeader !== "string") {
    return false;
  }

  const canonical = JSON.stringify(sortObjectDeep(payload));
  const expected = crypto.createHmac("sha512", secret).update(canonical).digest("hex");

  const actualBuf = Buffer.from(signatureHeader.trim().toLowerCase(), "utf8");
  const expectedBuf = Buffer.from(expected.toLowerCase(), "utf8");
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function isNowPaymentsConfigured(): boolean {
  return Boolean(process.env.NOWPAYMENTS_API_KEY?.trim());
}

export async function createNowPaymentsInvoice(params: {
  orderSpec: AuthoritativeOrderSpec;
  userUid?: string;
  baseUrl: string;
}): Promise<{
  orderId: string;
  invoiceId: string;
  invoiceUrl: string;
  orderLogged: boolean;
}> {
  const apiKey = process.env.NOWPAYMENTS_API_KEY?.trim() || "";
  if (!apiKey) {
    throw new Error("GATEWAY_PENDING");
  }

  const orderId = `ds_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const apiBase = getSafeApiBase();
  const safeBaseUrl = params.baseUrl.replace(/\/$/, "");

  const ipnCallbackUrl =
    process.env.NOWPAYMENTS_IPN_URL?.trim() ||
    `${safeBaseUrl}/api/payments/nowpayments/webhook`;

  const response = await fetch(`${apiBase}/v1/invoice`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({
      price_amount: params.orderSpec.amountUsd,
      price_currency: "usd",
      order_id: orderId,
      order_description: params.orderSpec.description,
      ipn_callback_url: ipnCallbackUrl,
      success_url: `${safeBaseUrl}/?payment=success&order=${orderId}`,
      cancel_url: `${safeBaseUrl}/?payment=cancelled`,
    }),
  });

  if (!response.ok) {
    throw new Error(`NOWPayments invoice request failed with status ${response.status}.`);
  }

  const data = (await response.json()) as { id?: string | number; invoice_url?: string };
  if (!data?.invoice_url) {
    throw new Error("NOWPayments did not return an invoice URL.");
  }

  const invoiceId = String(data.id ?? "");
  let orderLogged = false;
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const safeUid =
      params.userUid && /^[a-zA-Z0-9_-]{1,128}$/.test(params.userUid)
        ? params.userUid
        : "";
    const { error } = await supabase.from("payment_orders").insert({
      order_id: orderId,
      user_uid: safeUid,
      item_type: params.orderSpec.itemType,
      item_id: params.orderSpec.itemId,
      billing_cycle: params.orderSpec.billingCycle,
      amount_usd: params.orderSpec.amountUsd,
      provider: "nowpayments",
      provider_invoice_id: invoiceId,
      provider_payment_status: "pending",
    });
    if (error) {
      console.error("Supabase payment_orders insert error:", error.code, error.message);
    } else {
      orderLogged = true;
    }
  }

  return {
    orderId,
    invoiceId,
    invoiceUrl: data.invoice_url,
    orderLogged,
  };
}

const CREDIT_PACK_AMOUNTS: Record<string, number> = {
  "pack-100": 100,
  "pack-350": 350,
  "pack-1000": 1000,
};

const PLAN_HOSTED_LINK_LIMITS: Record<string, number> = {
  creator: 250,
  pro: 1500,
  agency: 10000,
};

export async function recordPaymentStatusUpdate(params: {
  orderId: string;
  paymentStatus: string;
  invoiceId?: string;
}): Promise<boolean> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return false;

  const { data: existingOrder } = await supabase
    .from("payment_orders")
    .select("order_id, user_uid, item_type, item_id, billing_cycle, provider_payment_status")
    .eq("order_id", params.orderId)
    .maybeSingle();

  const normalizedStatus = params.paymentStatus.slice(0, 40).toLowerCase();

  const isTerminalTarget =
    normalizedStatus === "finished" || normalizedStatus === "confirmed";

  let didTransitionToComplete = false;
  if (isTerminalTarget) {
    const updatePayload: Record<string, string> = {
      provider_payment_status: normalizedStatus,
      updated_at: new Date().toISOString(),
    };
    if (params.invoiceId) {
      updatePayload.provider_invoice_id = params.invoiceId.slice(0, 128);
    }

    const { data: updatedRows, error } = await supabase
      .from("payment_orders")
      .update(updatePayload)
      .eq("order_id", params.orderId)
      .not("provider_payment_status", "in", "(finished,confirmed)")
      .select("order_id");

    if (error) {
      console.error("Supabase payment_orders update error:", error.message);
      return false;
    }
    didTransitionToComplete = Array.isArray(updatedRows) && updatedRows.length > 0;
  } else {
    const updatePayload: Record<string, string> = {
      provider_payment_status: normalizedStatus,
      updated_at: new Date().toISOString(),
    };
    if (params.invoiceId) {
      updatePayload.provider_invoice_id = params.invoiceId.slice(0, 128);
    }

    const { error } = await supabase
      .from("payment_orders")
      .update(updatePayload)
      .eq("order_id", params.orderId);

    if (error) {
      console.error("Supabase payment_orders update error:", error.message);
      return false;
    }
  }

  if (!didTransitionToComplete || !existingOrder || !existingOrder.user_uid) {
    return didTransitionToComplete;
  }

  if (existingOrder.item_type === "credit_pack") {
    const creditDelta = CREDIT_PACK_AMOUNTS[existingOrder.item_id] || 0;
    if (creditDelta > 0) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("credits_balance, total_earned_credits")
        .eq("uid", existingOrder.user_uid)
        .maybeSingle();

      if (profile) {
        await supabase
          .from("profiles")
          .update({
            credits_balance: Number(profile.credits_balance || 0) + creditDelta,
            total_earned_credits:
              Number(profile.total_earned_credits || 0) + creditDelta,
            updated_at: new Date().toISOString(),
          })
          .eq("uid", existingOrder.user_uid);
      }
    }
    return true;
  }

  if (existingOrder.item_type === "plan") {
    const linkLimit = PLAN_HOSTED_LINK_LIMITS[existingOrder.item_id];
    if (linkLimit) {
      const durationDays = existingOrder.billing_cycle === "annual" ? 365 : 30;
      const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();
      const { error: planError } = await supabase
        .from("profiles")
        .update({
          active_plan: existingOrder.item_id,
          plan_billing_cycle: existingOrder.billing_cycle === "annual" ? "annual" : "monthly",
          plan_expires_at: expiresAt,
          hosted_links_limit: linkLimit,
          updated_at: new Date().toISOString(),
        })
        .eq("uid", existingOrder.user_uid);

      if (planError) {
        console.error("Supabase plan activation error:", planError.message);
      }
    }
  }

  return true;
}

export async function recordNowPaymentsStatusUpdate(params: {
  orderId: string;
  paymentStatus: string;
  invoiceId?: string;
}): Promise<void> {
  await recordPaymentStatusUpdate(params);
}

export async function getPaymentOrderStatus(orderId: string): Promise<{
  orderId: string;
  itemType: string;
  itemId: string;
  billingCycle: string;
  amountUsd: number;
  status: string;
  provider?: string;
} | null> {
  const supabase = getSupabaseServerClient();
  if (!supabase || !/^[a-zA-Z0-9_-]{6,128}$/.test(orderId)) {
    return null;
  }

  const { data, error } = await supabase
    .from("payment_orders")
    .select("order_id, item_type, item_id, billing_cycle, amount_usd, provider, provider_payment_status")
    .eq("order_id", orderId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return {
    orderId: data.order_id,
    itemType: data.item_type,
    itemId: data.item_id,
    billingCycle: data.billing_cycle,
    amountUsd: Number(data.amount_usd || 0),
    status: data.provider_payment_status,
    provider: typeof data.provider === "string" ? data.provider : undefined,
  };
}
