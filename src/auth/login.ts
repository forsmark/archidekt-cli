import { ArchidektError } from "../errors.js";

const LOGIN_PATH = "https://archidekt.com/api/rest-auth/login/";
/** Field in the login response that holds the token. Confirmed in Task 9 Step 1. */
const TOKEN_FIELD = "token";

export interface LoginOptions {
  username: string;
  password: string;
  fetchFn?: typeof fetch;
}

export async function login(opts: LoginOptions): Promise<string> {
  const fetchFn = opts.fetchFn ?? globalThis.fetch;
  let res: Response;
  try {
    res = await fetchFn(LOGIN_PATH, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ username: opts.username, password: opts.password }),
    });
  } catch (err) {
    throw new ArchidektError("NETWORK", err instanceof Error ? err.message : String(err));
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (res.status === 400 || res.status === 401 || res.status === 403) {
    throw new ArchidektError("AUTH_INVALID", "Login failed — check username and password", {
      status: res.status,
      details: data,
    });
  }
  if (res.status < 200 || res.status >= 300) {
    throw new ArchidektError("HTTP", `Login HTTP ${res.status}`, { status: res.status, details: data });
  }
  const token = (data as Record<string, unknown> | null)?.[TOKEN_FIELD];
  if (typeof token !== "string" || !token) {
    throw new ArchidektError("SCHEMA", `Login response missing "${TOKEN_FIELD}" field`, { details: data });
  }
  return token;
}
