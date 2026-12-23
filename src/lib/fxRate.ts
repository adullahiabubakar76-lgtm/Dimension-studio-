export type FxRateSource = "live" | "static" | "fallback";

export interface LiveUsdToNgnQuote {
  rate: number;
  source: FxRateSource;
  provider: string;
  updatedAt: string;
}

const FX_CACHE_TTL_MS = 15 * 60 * 1000;
const FETCH_TIMEOUT_MS = 4500;
const MIN_SANE_NGN_RATE = 500;
const MAX_SANE_NGN_RATE = 10000;
const DEFAULT_FALLBACK_RATE = 1600;

let cachedQuote: { quote: LiveUsdToNgnQuote; expiresAt: number } | null = null;
let inFlightFetch: Promise<LiveUsdToNgnQuote> | null = null;

function getConfiguredFallbackRate(): number {
  const raw = Number(process.env.PAYSTACK_USD_TO_NGN_RATE?.trim());
  if (Number.isFinite(raw) && raw >= MIN_SANE_NGN_RATE && raw <= MAX_SANE_NGN_RATE) {
    return raw;
  }
  return DEFAULT_FALLBACK_RATE;
}

function isSaneRate(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= MIN_SANE_NGN_RATE &&
    value <= MAX_SANE_NGN_RATE
  );
}

async function fetchFromPrimaryErApi(): Promise<LiveUsdToNgnQuote | null> {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      result?: string;
      time_last_update_utc?: string;
      rates?: { NGN?: number };
    };
    const rate = data?.rates?.NGN;
    if (data?.result !== "success" || !isSaneRate(rate)) return null;
    return {
      rate: Math.round(rate * 100) / 100,
      source: "live",
      provider: "open.er-api.com",
      updatedAt:
        typeof data.time_last_update_utc === "string"
          ? data.time_last_update_utc
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

async function fetchFromJsDelivrCurrencyApi(): Promise<LiveUsdToNgnQuote | null> {
  try {
    const res = await fetch(
      "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json",
      {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      date?: string;
      usd?: { ngn?: number };
    };
    const rate = data?.usd?.ngn;
    if (!isSaneRate(rate)) return null;
    return {
      rate: Math.round(rate * 100) / 100,
      source: "live",
      provider: "currency-api",
      updatedAt: typeof data.date === "string" ? data.date : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function isLiveFxEnabled(): boolean {
  const mode = (process.env.PAYSTACK_FX_MODE?.trim() || "live").toLowerCase();
  return mode !== "static";
}

/**
 * Resolves the USD -> NGN conversion rate using live market FX feeds (cached
 * for 15 minutes with concurrency deduplication), falling back cleanly to
 * PAYSTACK_USD_TO_NGN_RATE if upstream providers are unreachable.
 */
export async function getUsdToNgnQuote(): Promise<LiveUsdToNgnQuote> {
  if (!isLiveFxEnabled()) {
    return {
      rate: getConfiguredFallbackRate(),
      source: "static",
      provider: "env",
      updatedAt: new Date().toISOString(),
    };
  }

  const now = Date.now();
  if (cachedQuote && now < cachedQuote.expiresAt) {
    return cachedQuote.quote;
  }

  if (inFlightFetch) {
    return inFlightFetch;
  }

  inFlightFetch = (async () => {
    try {
      const live =
        (await fetchFromPrimaryErApi()) || (await fetchFromJsDelivrCurrencyApi());
      if (live) {
        cachedQuote = { quote: live, expiresAt: Date.now() + FX_CACHE_TTL_MS };
        return live;
      }

      // If we have a previously fetched live quote, keep using it briefly before falling back
      if (cachedQuote) {
        return cachedQuote.quote;
      }

      const fallback: LiveUsdToNgnQuote = {
        rate: getConfiguredFallbackRate(),
        source: "fallback",
        provider: "env",
        updatedAt: new Date().toISOString(),
      };
      // Retry upstream sooner (2 minutes) on fallback
      cachedQuote = { quote: fallback, expiresAt: Date.now() + 2 * 60 * 1000 };
      return fallback;
    } finally {
      inFlightFetch = null;
    }
  })();

  return inFlightFetch;
}
