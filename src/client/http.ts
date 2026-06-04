import { ArchidektError } from "../errors.js";

/** Header scheme for the auth token. Pinned/confirmed in Task 9. */
export const AUTH_SCHEME = "Bearer";

export interface HttpClient {
  request<T = unknown>(req: HttpRequest): Promise<T>;
}

export interface HttpRequest {
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  path: string;
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
}

export interface HttpClientOptions {
  token?: string;
  fetchFn?: typeof fetch;
  baseUrl?: string;
  timeoutMs?: number;
  retry?: number;
  retryDelayMs?: number;
  userAgent?: string;
}

const DEFAULT_BASE = "https://archidekt.com/api";

export function createHttpClient(opts: HttpClientOptions = {}): HttpClient {
  const fetchFn = opts.fetchFn ?? globalThis.fetch;
  const baseUrl = opts.baseUrl ?? DEFAULT_BASE;
  const timeoutMs = opts.timeoutMs ?? 30_000;
  const retry = opts.retry ?? 1;
  const retryDelayMs = opts.retryDelayMs ?? 500;
  const userAgent = opts.userAgent ?? "archidekt-cli/0.1.0";

  async function once(req: HttpRequest): Promise<unknown> {
    const url = new URL(baseUrl + req.path);
    if (req.query) {
      for (const [k, v] of Object.entries(req.query)) {
        if (v !== undefined) url.searchParams.set(k, String(v));
      }
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(url.toString(), {
        method: req.method,
        headers: {
          ...(opts.token ? { authorization: `${AUTH_SCHEME} ${opts.token}` } : {}),
          "user-agent": userAgent,
          ...(req.body !== undefined ? { "content-type": "application/json" } : {}),
          accept: "application/json",
        },
        body: req.body !== undefined ? JSON.stringify(req.body) : undefined,
        signal: controller.signal,
      });
      const text = await res.text();
      if (text.startsWith("Client Unavailable")) {
        throw new ArchidektError("SCHEMA", "Archidekt returned the client fallback — wrong API path", {
          status: res.status,
          details: text.slice(0, 200),
        });
      }
      const data = text.length > 0 ? safeJson(text) : null;
      if (res.status >= 200 && res.status < 300) return data;
      if (res.status === 401 || res.status === 403) {
        throw new ArchidektError("AUTH_INVALID", "Token rejected or insufficient", {
          status: res.status,
          details: data,
        });
      }
      if (res.status === 404) {
        throw new ArchidektError("NOT_FOUND", "Resource not found", { status: 404, details: data });
      }
      if (res.status === 400 || res.status === 422) {
        throw new ArchidektError("VALIDATION", "Invalid request", { status: res.status, details: data });
      }
      throw new ArchidektError("HTTP", `HTTP ${res.status}`, { status: res.status, details: data });
    } finally {
      clearTimeout(timer);
    }
  }

  function isRetryable(err: unknown): boolean {
    if (err instanceof ArchidektError) return err.code === "HTTP" && (err.status ?? 0) >= 500;
    return true;
  }

  return {
    async request<T = unknown>(req: HttpRequest): Promise<T> {
      let attempt = 0;
      let lastErr: unknown;
      while (attempt <= retry) {
        try {
          return (await once(req)) as T;
        } catch (err) {
          lastErr = err;
          if (attempt === retry || !isRetryable(err)) break;
          await new Promise((r) => setTimeout(r, retryDelayMs));
          attempt += 1;
        }
      }
      if (lastErr instanceof ArchidektError) throw lastErr;
      const message = lastErr instanceof Error ? lastErr.message : String(lastErr);
      throw new ArchidektError("NETWORK", message);
    },
  };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
