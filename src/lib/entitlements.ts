import crypto from "crypto";
import { getSupabaseServerClient } from "./supabaseServer.ts";
import {
  type AccountEntitlementStatus,
  normalizePlanId,
  PLAN_ENTITLEMENTS,
  type PlanId,
} from "../types/pricing.ts";

// Fail-closed in-memory fallback counter used if Supabase table grants aren't active yet
const memoryUsage = new Map<string, number>();

export function getCurrentMonthKey(): string {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function buildGuestOwnerKey(ipAddress: string | undefined): string {
  const raw = (ipAddress || "unknown").trim().slice(0, 80);
  const digest = crypto.createHash("sha256").update(`ds-guest:${raw}`).digest("hex").slice(0, 24);
  return `guest_${digest}`;
}

interface ResolvedUserPlan {
  planId: PlanId;
  billingCycle: "none" | "monthly" | "annual";
  expiresAt: string | null;
  hostedLinksLimit: number;
}

async function resolveUserPlanFromDb(uid: string): Promise<ResolvedUserPlan> {
  const freeDefault: ResolvedUserPlan = {
    planId: "free",
    billingCycle: "none",
    expiresAt: null,
    hostedLinksLimit: PLAN_ENTITLEMENTS.free.hostedLinksPerMonth,
  };

  const supabase = getSupabaseServerClient();
  if (!supabase || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
    return freeDefault;
  }

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("active_plan, plan_billing_cycle, plan_expires_at, hosted_links_limit")
      .eq("uid", uid)
      .maybeSingle();

    if (error || !data) {
      return freeDefault;
    }

    const rawPlan = normalizePlanId(data.active_plan);
    const expiresAt =
      typeof data.plan_expires_at === "string" ? data.plan_expires_at : null;

    if (rawPlan !== "free" && expiresAt) {
      const expiresMs = Date.parse(expiresAt);
      if (Number.isFinite(expiresMs) && expiresMs < Date.now()) {
        return freeDefault;
      }
    }

    const planEntitlements = PLAN_ENTITLEMENTS[rawPlan];
    const dbLimit = Number(data.hosted_links_limit);
    const hostedLinksLimit =
      rawPlan === "free"
        ? planEntitlements.hostedLinksPerMonth
        : Number.isFinite(dbLimit) && dbLimit >= planEntitlements.hostedLinksPerMonth
        ? Math.floor(dbLimit)
        : planEntitlements.hostedLinksPerMonth;

    const cycle =
      data.plan_billing_cycle === "annual" || data.plan_billing_cycle === "monthly"
        ? data.plan_billing_cycle
        : "none";

    return {
      planId: rawPlan,
      billingCycle: rawPlan === "free" ? "none" : cycle,
      expiresAt: rawPlan === "free" ? null : expiresAt,
      hostedLinksLimit,
    };
  } catch {
    return freeDefault;
  }
}

async function getHostedLinksUsed(ownerKey: string, monthKey: string): Promise<number> {
  const memKey = `${ownerKey}:${monthKey}`;
  const memCount = memoryUsage.get(memKey) || 0;

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return memCount;
  }

  try {
    const { data, error } = await supabase
      .from("hosted_link_usage")
      .select("links_used")
      .eq("owner_key", ownerKey)
      .eq("month_key", monthKey)
      .maybeSingle();

    if (error || !data) {
      return memCount;
    }

    const dbCount = Math.max(0, Math.floor(Number(data.links_used || 0)));
    return Math.max(dbCount, memCount);
  } catch {
    return memCount;
  }
}

export async function getAccountEntitlements(params: {
  uid?: string | null;
  ipAddress?: string;
}): Promise<AccountEntitlementStatus> {
  const monthKey = getCurrentMonthKey();
  const isAuthenticated = Boolean(params.uid && /^[a-zA-Z0-9_-]{1,128}$/.test(params.uid));
  const ownerKey = isAuthenticated
    ? `uid_${params.uid}`
    : buildGuestOwnerKey(params.ipAddress);

  const plan = isAuthenticated && params.uid
    ? await resolveUserPlanFromDb(params.uid)
    : {
        planId: "free" as PlanId,
        billingCycle: "none" as const,
        expiresAt: null,
        hostedLinksLimit: PLAN_ENTITLEMENTS.free.hostedLinksPerMonth,
      };

  const used = await getHostedLinksUsed(ownerKey, monthKey);
  const remaining = Math.max(0, plan.hostedLinksLimit - used);
  const entitlements = PLAN_ENTITLEMENTS[plan.planId];

  return {
    planId: plan.planId,
    planName: entitlements.name,
    billingCycle: plan.billingCycle,
    expiresAt: plan.expiresAt,
    hostedLinksLimit: plan.hostedLinksLimit,
    hostedLinksUsed: used,
    hostedLinksRemaining: remaining,
    monthKey,
    entitlements,
    authenticated: isAuthenticated,
  };
}

export async function consumeHostedLinkQuota(params: {
  uid?: string | null;
  ipAddress?: string;
}): Promise<{ allowed: boolean; status: AccountEntitlementStatus }> {
  const status = await getAccountEntitlements(params);
  if (status.hostedLinksUsed >= status.hostedLinksLimit) {
    return { allowed: false, status };
  }

  const ownerKey = status.authenticated && params.uid
    ? `uid_${params.uid}`
    : buildGuestOwnerKey(params.ipAddress);
  const monthKey = status.monthKey;
  const memKey = `${ownerKey}:${monthKey}`;
  const nextCount = status.hostedLinksUsed + 1;

  memoryUsage.set(memKey, nextCount);

  const supabase = getSupabaseServerClient();
  if (supabase) {
    try {
      const { error } = await supabase
        .from("hosted_link_usage")
        .upsert(
          {
            owner_key: ownerKey,
            month_key: monthKey,
            links_used: nextCount,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "owner_key,month_key" }
        );
      if (error) {
        console.error("Supabase hosted_link_usage upsert error:", error.code, error.message);
      }
    } catch {
      // In-memory counter still enforces limit safely
    }
  }

  return {
    allowed: true,
    status: {
      ...status,
      hostedLinksUsed: nextCount,
      hostedLinksRemaining: Math.max(0, status.hostedLinksLimit - nextCount),
    },
  };
}
