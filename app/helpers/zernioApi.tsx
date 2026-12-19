// Backend only. Thin client for Zernio API v2 (https://api.zernio.com/v2).
// One server-side key (ZERNIO_API_KEY); every call is read-only in this phase.

const BASE_URL = "https://api.zernio.com/v2";

type Query = Record<string, string | number | boolean | undefined | null>;

type ZernioError = Error & { status?: number; code?: string };

type Page<T> = {
  data?: T[];
  pagination?: { nextCursor?: string | null; hasMore?: boolean };
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type SendOptions = { method?: "GET" | "POST"; body?: unknown; idempotencyKey?: string };

async function request<T>(path: string, query: Query = {}, options: SendOptions = {}): Promise<T> {
  const key = process.env.ZERNIO_API_KEY;
  if (!key) {
    throw new Error(
      "ZERNIO_API_KEY is not set. Connect your Zernio API key in Floot to sync data."
    );
  }

  const url = new URL(BASE_URL + path);
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(name, String(value));
    }
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const headers: Record<string, string> = { Authorization: `Bearer ${key}`, Accept: "application/json" };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;
    const response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    if (response.ok) {
      const text = await response.text();
      return (text ? JSON.parse(text) : {}) as T;
    }

    const text = await response.text();
    let code = "";
    let message = text.slice(0, 300);
    let retryable = false;
    try {
      const body = JSON.parse(text);
      code = body?.error?.code ?? "";
      message = body?.error?.message ?? message;
      retryable = Boolean(body?.error?.retryable);
    } catch {
      // Body was not JSON; keep the raw text.
    }

    const canRetry = response.status === 429 || response.status >= 500 || retryable;
    if (canRetry && attempt < 2) {
      const retryAfter = Number(response.headers.get("retry-after"));
      const waitMs =
        Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter, 20) * 1000
          : 1500 * (attempt + 1);
      await sleep(waitMs);
      continue;
    }

    const error: ZernioError = new Error(
      `Zernio ${path} failed (${response.status}${code ? ` ${code}` : ""}): ${message}`
    );
    error.status = response.status;
    error.code = code;
    throw error;
  }
  throw new Error(`Zernio ${path} failed after retries`);
}

async function listAll<T>(path: string, query: Query = {}, maxPages = 20): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const result = await request<Page<T>>(path, { ...query, limit: 100, cursor });
    items.push(...(result.data ?? []));
    const next = result.pagination?.nextCursor;
    if (!result.pagination?.hasMore || !next) break;
    cursor = next;
  }
  return items;
}

async function post<T>(path: string, body: unknown, idempotencyKey?: string): Promise<T> {
  return request<T>(path, {}, { method: "POST", body, idempotencyKey });
}

export const zernioApi = { request, listAll, post };