import Coingecko from "@coingecko/coingecko-typescript";

let clientInstance: Coingecko | null = null;

/**
 * Reusable server-side CoinGecko Pro/Analyst SDK singleton.
 * Reads COINGECKO_PRO_API_KEY from server environment variables only.
 */
export function getCoingeckoClient(): Coingecko {
  if (!clientInstance) {
    const apiKey = process.env["COINGECKO_PRO_API_KEY"];
    if (!apiKey) {
      throw new Error(
        "Missing COINGECKO_PRO_API_KEY environment variable. Set it in .env.local."
      );
    }
    clientInstance = new Coingecko({
      proAPIKey: apiKey,
      environment: "pro",
      maxRetries: 2,
    });
  }
  return clientInstance;
}

/**
 * Typed error formatter following CoinGecko TypeScript SDK rules.
 */
export function formatCoingeckoError(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  if (err instanceof Coingecko.RateLimitError) {
    return {
      status: 429,
      code: "RATE_LIMITED",
      message: "CoinGecko API rate limit reached. Please retry shortly.",
    };
  }
  if (err instanceof Coingecko.NotFoundError) {
    return {
      status: 404,
      code: "NOT_FOUND",
      message: "Requested CoinGecko asset or pool was not found.",
    };
  }
  if (err instanceof Coingecko.AuthenticationError) {
    return {
      status: 401,
      code: "AUTH_ERROR",
      message: "CoinGecko API authentication failed. Check COINGECKO_PRO_API_KEY.",
    };
  }
  if (err instanceof Coingecko.APIError) {
    return {
      status: err.status ?? 502,
      code: "COINGECKO_API_ERROR",
      message: err.message || "CoinGecko API returned an error.",
    };
  }
  if (err instanceof Error) {
    return {
      status: 500,
      code: "INTERNAL_ERROR",
      message: err.message,
    };
  }
  return {
    status: 500,
    code: "UNKNOWN_ERROR",
    message: "An unexpected error occurred.",
  };
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();

/**
 * Simple server-side TTL cache with in-flight request deduplication
 * so concurrent page loads never stampede CoinGecko API quotas.
 */
export async function cachedFetch<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>
): Promise<{ data: T; cached: boolean; fetchedAt: string }> {
  const now = Date.now();
  const existing = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (existing && existing.expiresAt > now) {
    return {
      data: existing.value,
      cached: true,
      fetchedAt: new Date(existing.expiresAt - ttlMs).toISOString(),
    };
  }

  const inflight = inflightRequests.get(key) as Promise<T> | undefined;
  if (inflight) {
    const data = await inflight;
    return { data, cached: true, fetchedAt: new Date().toISOString() };
  }

  const promise = fetcher()
    .then((result) => {
      memoryCache.set(key, { value: result, expiresAt: Date.now() + ttlMs });
      return result;
    })
    .finally(() => {
      inflightRequests.delete(key);
    });

  inflightRequests.set(key, promise);
  const data = await promise;
  return { data, cached: false, fetchedAt: new Date().toISOString() };
}
