# archidekt-cli Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `archidekt-cli`, an agent-driven JSON-only CLI wrapping the Archidekt MTG REST API (decks, cards, collection, folders, user), cloned from `hevy-cli` and obeying the repo CLI Architecture contract.

**Architecture:** Layered per the contract — `bin.ts` (wire-up) → `cli/<resource>.ts` (flags→client) → `client/<resource>.ts` (fetch+zod) → `schemas/` (zod source of truth), with `auth/`, `errors.ts`, `output.ts` as the contract-enforcement edges. Reads need no auth; writes use a keychain-stored bearer token obtained from username+password login.

**Tech Stack:** Node ESM + TypeScript (`tsc` build, `.js` import specifiers), `commander`, `zod`, `cli-table3`, `vitest` + `msw`, dependency injection (`fetchFn`/`store`/writers). Same dep versions as `hevy-cli`.

**Reference:** `/home/forsmark/Development/hevy-cli/src/` is the canonical shape. `/home/forsmark/Development/CLI_ARCHITECTURE.md` is the contract. Spec: `docs/superpowers/specs/2026-06-04-archidekt-cli-design.md`.

**Working directory:** `/home/forsmark/Development/archidekt-cli` (git already initialized).

---

## Key differences from hevy-cli (read before starting)

1. **Auth is a bearer token, not an `api-key` header, and reads need no token.** `http.ts` sets `Authorization: <scheme> <token>` only when a token is present; the scheme (`Bearer` vs `Token`) is a single constant pinned in Task 9.
2. **`runWithHttp` takes `requireAuth`.** Read commands call it with `requireAuth: false` (no token → still runs). Write/collection/folder commands pass `requireAuth: true` (no token → `AUTH_MISSING`).
3. **"Client Unavailable" fallback.** Wrong paths return HTTP 200/404 with body text starting `"Client Unavailable"`. `http.ts` detects this and throws `SCHEMA` so it never silently parses garbage.
4. **Schemas are deliberately loose (`.passthrough()`, optional fields).** The API is open-beta and drifts; validate the few fields we read, allow the rest.
5. **Token obtained via `POST /rest-auth/login/`** with `{username, password}` (Task 9 probes the real response to pin the token field + header scheme before any other auth code is finalized).

---

## Task 0: Project scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.eslintrc.json`, `.prettierrc`, `src/` tree dirs

- [ ] **Step 1: Write `package.json`**

```json
{
  "name": "archidekt",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "engines": { "node": ">=20.0.0" },
  "bin": { "archidekt": "./dist/bin.js" },
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "dev": "tsx src/bin.ts",
    "archidekt": "tsx src/bin.ts",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:live": "LIVE=1 vitest run --testNamePattern @live",
    "lint": "eslint src --ext .ts",
    "format": "prettier --write ."
  },
  "dependencies": {
    "commander": "14.0.3",
    "zod": "4.4.3",
    "cli-table3": "0.6.5"
  },
  "devDependencies": {
    "@types/node": "25.9.1",
    "@typescript-eslint/eslint-plugin": "8.59.4",
    "@typescript-eslint/parser": "8.59.4",
    "eslint": "10.4.0",
    "msw": "2.14.6",
    "prettier": "3.8.3",
    "tsx": "4.22.3",
    "typescript": "6.0.3",
    "vitest": "4.1.6"
  }
}
```

- [ ] **Step 2: Write `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": false,
    "sourceMap": false
  },
  "include": ["src/**/*.ts"],
  "exclude": ["**/*.test.ts", "src/e2e.test.ts"]
}
```

- [ ] **Step 3: Write `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
```

- [ ] **Step 4: Write `.prettierrc`**

```json
{ "printWidth": 100, "semi": true, "singleQuote": false }
```

- [ ] **Step 5: Write `.eslintrc.json`**

```json
{
  "root": true,
  "parser": "@typescript-eslint/parser",
  "plugins": ["@typescript-eslint"],
  "extends": ["eslint:recommended", "plugin:@typescript-eslint/recommended"],
  "parserOptions": { "ecmaVersion": 2022, "sourceType": "module" },
  "env": { "node": true, "es2022": true }
}
```

- [ ] **Step 6: Install deps and create dirs**

Run:
```bash
cd /home/forsmark/Development/archidekt-cli
npm install
mkdir -p src/auth src/client src/schemas src/cli
```
Expected: `node_modules/` populated, no install errors.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: scaffold archidekt-cli project"
```

---

## Task 1: errors.ts

**Files:**
- Create: `src/errors.ts`
- Test: `src/errors.test.ts`

- [ ] **Step 1: Write the failing test** — `src/errors.test.ts`

```ts
import { describe, it, expect } from "vitest";
import { ArchidektError, exitCodeFor } from "./errors.js";

describe("ArchidektError", () => {
  it("serializes to the contract shape", () => {
    const e = new ArchidektError("NOT_FOUND", "missing", { status: 404, details: { x: 1 } });
    expect(e.toJSON()).toEqual({
      error: { code: "NOT_FOUND", message: "missing", status: 404, details: { x: 1 } },
    });
  });

  it("defaults status and details to null", () => {
    const e = new ArchidektError("NETWORK", "down");
    expect(e.toJSON().error).toMatchObject({ status: null, details: null });
  });
});

describe("exitCodeFor", () => {
  it.each([
    ["AUTH_MISSING", 2], ["AUTH_INVALID", 2], ["VALIDATION", 3],
    ["NOT_FOUND", 4], ["NETWORK", 5], ["SCHEMA", 6], ["HTTP", 1],
  ] as const)("%s -> %i", (code, exit) => {
    expect(exitCodeFor(code)).toBe(exit);
  });
});
```

- [ ] **Step 2: Run test, verify it fails**

Run: `npx vitest run src/errors.test.ts`
Expected: FAIL — cannot find `./errors.js`.

- [ ] **Step 3: Write `src/errors.ts`**

```ts
export const ERROR_CODES = {
  AUTH_MISSING: "AUTH_MISSING",
  AUTH_INVALID: "AUTH_INVALID",
  NOT_FOUND: "NOT_FOUND",
  VALIDATION: "VALIDATION",
  HTTP: "HTTP",
  NETWORK: "NETWORK",
  SCHEMA: "SCHEMA",
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

export interface ErrorJSON {
  error: { code: ErrorCode; message: string; status: number | null; details: unknown };
}

export class ArchidektError extends Error {
  readonly code: ErrorCode;
  readonly status: number | null;
  readonly details: unknown;

  constructor(code: ErrorCode, message: string, opts: { status?: number; details?: unknown } = {}) {
    super(message);
    this.name = "ArchidektError";
    this.code = code;
    this.status = opts.status ?? null;
    this.details = opts.details ?? null;
  }

  toJSON(): ErrorJSON {
    return {
      error: { code: this.code, message: this.message, status: this.status, details: this.details },
    };
  }
}

export function exitCodeFor(code: ErrorCode): number {
  switch (code) {
    case "AUTH_MISSING":
    case "AUTH_INVALID":
      return 2;
    case "VALIDATION":
      return 3;
    case "NOT_FOUND":
      return 4;
    case "NETWORK":
      return 5;
    case "SCHEMA":
      return 6;
    case "HTTP":
    default:
      return 1;
  }
}
```

- [ ] **Step 4: Run test, verify pass** — `npx vitest run src/errors.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/errors.ts src/errors.test.ts
git commit -m "feat: error model with typed codes and exit mapping"
```

---

## Task 2: output.ts

**Files:**
- Create: `src/output.ts`
- Test: `src/output.test.ts`

- [ ] **Step 1: Write the failing test** — `src/output.test.ts`

```ts
import { describe, it, expect } from "vitest";
import { writeData, writeError } from "./output.js";
import { ArchidektError } from "./errors.js";

describe("writeData", () => {
  it("writes pretty JSON to the injected writer in json mode", () => {
    let out = "";
    writeData({ a: 1 }, { mode: "json", writer: (s) => (out += s) });
    expect(JSON.parse(out)).toEqual({ a: 1 });
  });

  it("renders a table when a known prettyTag is given", () => {
    let out = "";
    writeData(
      { results: [{ id: 7, displayName: "Island", edition: { editioncode: "M21" }, rarity: "common" }] },
      { mode: "pretty", writer: (s) => (out += s), prettyTag: "cards.search" },
    );
    expect(out).toContain("Island");
    expect(out).toContain("7");
  });
});

describe("writeError", () => {
  it("emits the error JSON shape in json mode", () => {
    let out = "";
    writeError(new ArchidektError("NOT_FOUND", "nope", { status: 404 }), {
      mode: "json",
      writer: (s) => (out += s),
    });
    expect(JSON.parse(out)).toEqual({
      error: { code: "NOT_FOUND", message: "nope", status: 404, details: null },
    });
  });

  it("wraps non-ArchidektError as HTTP", () => {
    let out = "";
    writeError(new Error("boom"), { mode: "json", writer: (s) => (out += s) });
    expect(JSON.parse(out).error.code).toBe("HTTP");
  });
});
```

- [ ] **Step 2: Run test, verify it fails** — `npx vitest run src/output.test.ts` → FAIL (no `./output.js`).

- [ ] **Step 3: Write `src/output.ts`**

```ts
import Table from "cli-table3";
import { ArchidektError } from "./errors.js";

export type OutputMode = "json" | "pretty";
type Writer = (s: string) => void;

interface WriteOpts {
  mode: OutputMode;
  writer?: Writer;
  prettyTag?: string;
}

export function writeData(data: unknown, opts: WriteOpts): void {
  const w = opts.writer ?? ((s) => process.stdout.write(s));
  if (opts.mode === "json" || !opts.prettyTag) {
    w(JSON.stringify(data, null, 2) + "\n");
    return;
  }
  w(formatPretty(opts.prettyTag, data) + "\n");
}

export function writeError(err: unknown, opts: WriteOpts): void {
  const w = opts.writer ?? ((s) => process.stderr.write(s));
  const e =
    err instanceof ArchidektError
      ? err
      : new ArchidektError("HTTP", err instanceof Error ? err.message : String(err));
  if (opts.mode === "json") {
    w(JSON.stringify(e.toJSON(), null, 2) + "\n");
    return;
  }
  const RED = "\x1b[31m";
  const RESET = "\x1b[0m";
  w(`${RED}${e.code}: ${e.message}${RESET}\n`);
}

type Row = string[];

export function formatPretty(tag: string, data: unknown): string {
  const renderer = renderers[tag];
  if (!renderer) return JSON.stringify(data, null, 2);
  const { head, rows } = renderer(data);
  const t = new Table({ head });
  for (const r of rows) t.push(r);
  return t.toString();
}

function results(data: unknown): Array<Record<string, unknown>> {
  return ((data as { results?: Array<Record<string, unknown>> }).results ?? []);
}
function str(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

const renderers: Record<string, (data: unknown) => { head: string[]; rows: Row[] }> = {
  "cards.search": (data) => ({
    head: ["id", "name", "set", "rarity"],
    rows: results(data).map((c) => [
      str(c["id"]),
      str(c["displayName"]),
      str((c["edition"] as Record<string, unknown> | undefined)?.["editioncode"]),
      str(c["rarity"]),
    ]),
  }),
  "decks.search": (data) => ({
    head: ["id", "name", "format", "owner"],
    rows: results(data).map((d) => [
      str(d["id"]),
      str(d["name"]),
      str(d["deckFormat"]),
      str((d["owner"] as Record<string, unknown> | undefined)?.["username"]),
    ]),
  }),
};
```

- [ ] **Step 4: Run test, verify pass** — `npx vitest run src/output.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/output.ts src/output.test.ts
git commit -m "feat: output layer with json default and table renderers"
```

---

## Task 3: schemas/common.ts

**Files:**
- Create: `src/schemas/common.ts`
- Test: `src/schemas/common.test.ts`

- [ ] **Step 1: Write the failing test** — `src/schemas/common.test.ts`

```ts
import { describe, it, expect } from "vitest";
import { paginated } from "./common.js";
import { z } from "zod";

describe("paginated", () => {
  it("accepts the DRF envelope with typed results", () => {
    const schema = paginated(z.object({ id: z.number() }));
    const parsed = schema.parse({ count: 2, next: null, previous: null, results: [{ id: 1 }, { id: 2 }] });
    expect(parsed.count).toBe(2);
    expect(parsed.results).toHaveLength(2);
  });

  it("tolerates a missing previous field", () => {
    const schema = paginated(z.object({ id: z.number() }));
    expect(() => schema.parse({ count: 1, next: null, results: [{ id: 1 }] })).not.toThrow();
  });
});
```

- [ ] **Step 2: Run test, verify it fails** — `npx vitest run src/schemas/common.test.ts` → FAIL.

- [ ] **Step 3: Write `src/schemas/common.ts`**

```ts
import { z } from "zod";

/** Standard Django REST Framework pagination envelope. */
export function paginated<T extends z.ZodTypeAny>(item: T) {
  return z
    .object({
      count: z.number().int(),
      next: z.string().nullable().optional(),
      previous: z.string().nullable().optional(),
      results: z.array(item),
    })
    .passthrough();
}

/** A loose user stub embedded in decks/cards/etc. */
export const userStub = z
  .object({
    id: z.number().optional(),
    username: z.string().optional(),
  })
  .passthrough();
```

- [ ] **Step 4: Run test, verify pass** — `npx vitest run src/schemas/common.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/schemas/common.ts src/schemas/common.test.ts
git commit -m "feat: shared pagination + user-stub schemas"
```

---

## Task 4: client/_parse.ts

**Files:**
- Create: `src/client/_parse.ts`
- Test: `src/client/_parse.test.ts`

- [ ] **Step 1: Write the failing test** — `src/client/_parse.test.ts`

```ts
import { describe, it, expect } from "vitest";
import { z } from "zod";
import { parse } from "./_parse.js";
import { ArchidektError } from "../errors.js";

describe("parse", () => {
  it("returns typed data on a match", () => {
    expect(parse(z.object({ id: z.number() }), { id: 5 })).toEqual({ id: 5 });
  });

  it("throws SCHEMA on mismatch", () => {
    try {
      parse(z.object({ id: z.number() }), { id: "x" });
      throw new Error("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ArchidektError);
      expect((e as ArchidektError).code).toBe("SCHEMA");
    }
  });
});
```

- [ ] **Step 2: Run test, verify it fails** — `npx vitest run src/client/_parse.test.ts` → FAIL.

- [ ] **Step 3: Write `src/client/_parse.ts`**

```ts
import { z } from "zod";
import { ArchidektError } from "../errors.js";

export function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw new ArchidektError("SCHEMA", "Response did not match expected schema", {
      details: r.error.issues,
    });
  }
  return r.data;
}
```

- [ ] **Step 4: Run test, verify pass** — PASS.

- [ ] **Step 5: Commit**

```bash
git add src/client/_parse.ts src/client/_parse.test.ts
git commit -m "feat: schema parse helper raising SCHEMA on drift"
```

---

## Task 5: client/http.ts

**Files:**
- Create: `src/client/http.ts`
- Test: `src/client/http.test.ts`

- [ ] **Step 1: Write the failing test** — `src/client/http.test.ts`

```ts
import { describe, it, expect, vi } from "vitest";
import { createHttpClient } from "./http.js";
import { ArchidektError } from "../errors.js";

function res(status: number, body: unknown, asText = false) {
  return {
    status,
    text: async () => (asText ? String(body) : JSON.stringify(body)),
  } as Response;
}

describe("createHttpClient", () => {
  it("GETs a path and returns parsed JSON, no auth header when no token", async () => {
    const fetchFn = vi.fn(async () => res(200, { id: 1 }));
    const http = createHttpClient({ fetchFn: fetchFn as unknown as typeof fetch });
    const data = await http.request({ method: "GET", path: "/decks/1/" });
    expect(data).toEqual({ id: 1 });
    const [, init] = fetchFn.mock.calls[0];
    expect((init as RequestInit).headers).not.toHaveProperty("authorization");
  });

  it("adds the Authorization header when a token is present", async () => {
    const fetchFn = vi.fn(async () => res(200, {}));
    const http = createHttpClient({ token: "tok", fetchFn: fetchFn as unknown as typeof fetch });
    await http.request({ method: "GET", path: "/x/" });
    const [, init] = fetchFn.mock.calls[0];
    expect((init as RequestInit).headers).toMatchObject({ authorization: "Bearer tok" });
  });

  it("appends query params, skipping undefined", async () => {
    const fetchFn = vi.fn(async () => res(200, {}));
    const http = createHttpClient({ fetchFn: fetchFn as unknown as typeof fetch });
    await http.request({ method: "GET", path: "/cards/v2/", query: { name: "island", page: undefined } });
    const url = fetchFn.mock.calls[0][0] as string;
    expect(url).toContain("name=island");
    expect(url).not.toContain("page=");
  });

  it("maps 401 -> AUTH_INVALID", async () => {
    const fetchFn = vi.fn(async () => res(401, { detail: "no" }));
    const http = createHttpClient({ fetchFn: fetchFn as unknown as typeof fetch });
    await expect(http.request({ method: "GET", path: "/x/" })).rejects.toMatchObject({ code: "AUTH_INVALID" });
  });

  it("maps 404 -> NOT_FOUND", async () => {
    const fetchFn = vi.fn(async () => res(404, {}));
    const http = createHttpClient({ fetchFn: fetchFn as unknown as typeof fetch });
    await expect(http.request({ method: "GET", path: "/x/" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("maps 400 -> VALIDATION", async () => {
    const fetchFn = vi.fn(async () => res(400, { username: ["required"] }));
    const http = createHttpClient({ fetchFn: fetchFn as unknown as typeof fetch });
    await expect(http.request({ method: "POST", path: "/x/", body: {} })).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("detects the Client Unavailable fallback as SCHEMA", async () => {
    const fetchFn = vi.fn(async () => res(200, "Client Unavailable: You are requesting client routes", true));
    const http = createHttpClient({ fetchFn: fetchFn as unknown as typeof fetch });
    await expect(http.request({ method: "GET", path: "/cards/" })).rejects.toMatchObject({ code: "SCHEMA" });
  });

  it("retries 5xx then throws HTTP", async () => {
    const fetchFn = vi.fn(async () => res(503, {}));
    const http = createHttpClient({
      fetchFn: fetchFn as unknown as typeof fetch,
      retry: 1,
      retryDelayMs: 1,
    });
    await expect(http.request({ method: "GET", path: "/x/" })).rejects.toMatchObject({ code: "HTTP" });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("wraps fetch failure as NETWORK", async () => {
    const fetchFn = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });
    const http = createHttpClient({ fetchFn: fetchFn as unknown as typeof fetch, retry: 0 });
    await expect(http.request({ method: "GET", path: "/x/" })).rejects.toMatchObject({ code: "NETWORK" });
  });
});
```

- [ ] **Step 2: Run test, verify it fails** — FAIL (no `./http.js`).

- [ ] **Step 3: Write `src/client/http.ts`**

```ts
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
```

- [ ] **Step 4: Run test, verify pass** — `npx vitest run src/client/http.test.ts` → PASS (9 tests).

- [ ] **Step 5: Commit**

```bash
git add src/client/http.ts src/client/http.test.ts
git commit -m "feat: http client with optional bearer auth and status->error mapping"
```

---

## Task 6: auth/token-store.ts

**Files:**
- Create: `src/auth/token-store.ts`
- Test: `src/auth/token-store.test.ts`

- [ ] **Step 1: Write the failing test** — `src/auth/token-store.test.ts`

```ts
import { describe, it, expect, vi } from "vitest";
import { createTokenStore, type Exec } from "./token-store.js";

function fakeExec(impl: Partial<Record<string, () => { stdout: string; stderr: string; code: number }>>): Exec {
  return vi.fn(async (cmd, args) => {
    const key = `${cmd} ${args[0]}`;
    const fn = impl[key];
    return fn ? fn() : { stdout: "", stderr: "", code: 1 };
  });
}

describe("token-store (linux)", () => {
  it("get returns the looked-up token", async () => {
    const exec = fakeExec({ "secret-tool lookup": () => ({ stdout: "abc\n", stderr: "", code: 0 }) });
    const store = createTokenStore({ platform: "linux", exec });
    expect(await store.get()).toBe("abc");
  });

  it("get returns null when not found", async () => {
    const exec = fakeExec({ "secret-tool lookup": () => ({ stdout: "", stderr: "", code: 1 }) });
    const store = createTokenStore({ platform: "linux", exec });
    expect(await store.get()).toBeNull();
  });

  it("set passes the token to secret-tool store", async () => {
    const exec = fakeExec({ "secret-tool store": () => ({ stdout: "", stderr: "", code: 0 }) });
    const store = createTokenStore({ platform: "linux", exec });
    await expect(store.set("tok")).resolves.toBeUndefined();
  });
});

describe("token-store (darwin)", () => {
  it("get reads via security find-generic-password", async () => {
    const exec = fakeExec({ "security find-generic-password": () => ({ stdout: "tok\n", stderr: "", code: 0 }) });
    const store = createTokenStore({ platform: "darwin", exec });
    expect(await store.get()).toBe("tok");
  });
});
```

- [ ] **Step 2: Run test, verify it fails** — FAIL.

- [ ] **Step 3: Write `src/auth/token-store.ts`** (adapted from hevy: service/account renamed, `ArchidektError`)

```ts
import { spawn } from "node:child_process";
import { ArchidektError } from "../errors.js";

export type Platform = "linux" | "darwin" | "win32";

export interface ExecResult {
  stdout: string;
  stderr: string;
  code: number;
}
export type Exec = (cmd: string, args: string[], input?: string) => Promise<ExecResult>;

export interface TokenStore {
  get(): Promise<string | null>;
  set(token: string): Promise<void>;
  clear(): Promise<void>;
}

export interface TokenStoreOptions {
  platform?: Platform;
  exec?: Exec;
  service?: string;
  account?: string;
}

const DEFAULT_SERVICE = "archidekt-cli";
const DEFAULT_ACCOUNT = "token";

export function createTokenStore(opts: TokenStoreOptions = {}): TokenStore {
  const platform = opts.platform ?? (process.platform as Platform);
  const exec = opts.exec ?? nodeExec;
  const service = opts.service ?? DEFAULT_SERVICE;
  const account = opts.account ?? DEFAULT_ACCOUNT;

  switch (platform) {
    case "linux":
      return linuxStore(exec, service, account);
    case "darwin":
      return darwinStore(exec, service, account);
    case "win32":
      return win32Store(exec, service, account);
    default:
      throw new ArchidektError("HTTP", `Unsupported platform: ${platform}`);
  }
}

function linuxStore(exec: Exec, service: string, account: string): TokenStore {
  const base = ["service", service, "account", account];
  const missing = () =>
    new ArchidektError(
      "HTTP",
      "secret-tool not found. Install libsecret (e.g. `sudo dnf install libsecret`) or set ARCHIDEKT_TOKEN.",
    );
  return {
    async get() {
      try {
        const r = await exec("secret-tool", ["lookup", ...base]);
        return r.code === 0 ? r.stdout.trim() || null : null;
      } catch (err) {
        if (isENOENT(err)) throw missing();
        throw err;
      }
    },
    async set(token) {
      try {
        const r = await exec("secret-tool", ["store", "--label=Archidekt CLI token", ...base], token);
        if (r.code !== 0) throw new ArchidektError("HTTP", `secret-tool store failed: ${r.stderr}`);
      } catch (err) {
        if (isENOENT(err)) throw missing();
        throw err;
      }
    },
    async clear() {
      try {
        await exec("secret-tool", ["clear", ...base]);
      } catch (err) {
        if (isENOENT(err)) throw missing();
        throw err;
      }
    },
  };
}

function darwinStore(exec: Exec, service: string, account: string): TokenStore {
  return {
    async get() {
      const r = await exec("security", ["find-generic-password", "-s", service, "-a", account, "-w"]);
      return r.code !== 0 ? null : r.stdout.trim() || null;
    },
    async set(token) {
      const r = await exec("security", ["add-generic-password", "-s", service, "-a", account, "-w", token, "-U"]);
      if (r.code !== 0) throw new ArchidektError("HTTP", `security add failed: ${r.stderr}`);
    },
    async clear() {
      await exec("security", ["delete-generic-password", "-s", service, "-a", account]);
    },
  };
}

function win32Store(exec: Exec, service: string, _account: string): TokenStore {
  const notSupported = new ArchidektError(
    "HTTP",
    "Windows keychain access not implemented. Set ARCHIDEKT_TOKEN instead.",
  );
  return {
    async get() {
      throw notSupported;
    },
    async set() {
      throw notSupported;
    },
    async clear() {
      void service;
    },
  };
}

function isENOENT(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { code?: string }).code === "ENOENT";
}

const nodeExec: Exec = (cmd, args, input) =>
  new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("error", reject);
    child.on("close", (code) => resolve({ stdout, stderr, code: code ?? 0 }));
    if (input !== undefined) child.stdin.end(input);
    else child.stdin.end();
  });
```

- [ ] **Step 4: Run test, verify pass** — PASS.

- [ ] **Step 5: Commit**

```bash
git add src/auth/token-store.ts src/auth/token-store.test.ts
git commit -m "feat: cross-platform keychain token store"
```

---

## Task 7: auth/resolver.ts

**Files:**
- Create: `src/auth/resolver.ts`
- Test: `src/auth/resolver.test.ts`

- [ ] **Step 1: Write the failing test** — `src/auth/resolver.test.ts`

```ts
import { describe, it, expect } from "vitest";
import { resolveToken } from "./resolver.js";
import type { TokenStore } from "./token-store.js";

const store = (val: string | null): TokenStore => ({
  get: async () => val,
  set: async () => {},
  clear: async () => {},
});

describe("resolveToken", () => {
  it("prefers the flag", async () => {
    expect(await resolveToken({ flag: "F", env: { ARCHIDEKT_TOKEN: "E" }, store: store("K") })).toEqual({
      token: "F",
      source: "flag",
    });
  });

  it("falls back to env", async () => {
    expect(await resolveToken({ env: { ARCHIDEKT_TOKEN: "E" }, store: store("K") })).toEqual({
      token: "E",
      source: "env",
    });
  });

  it("falls back to keychain", async () => {
    expect(await resolveToken({ env: {}, store: store("K") })).toEqual({ token: "K", source: "keychain" });
  });

  it("returns none when nothing resolves", async () => {
    expect(await resolveToken({ env: {}, store: store(null) })).toEqual({ token: null, source: "none" });
  });
});
```

- [ ] **Step 2: Run test, verify it fails** — FAIL.

- [ ] **Step 3: Write `src/auth/resolver.ts`**

```ts
import type { TokenStore } from "./token-store.js";

export type Source = "flag" | "env" | "keychain" | "none";

export interface ResolveResult {
  token: string | null;
  source: Source;
}

export interface ResolveOptions {
  flag?: string;
  env?: NodeJS.ProcessEnv | Record<string, string | undefined>;
  store: TokenStore;
}

export async function resolveToken(opts: ResolveOptions): Promise<ResolveResult> {
  if (opts.flag) return { token: opts.flag, source: "flag" };
  const envTok = (opts.env ?? process.env).ARCHIDEKT_TOKEN;
  if (envTok) return { token: envTok, source: "env" };
  const stored = await opts.store.get();
  if (stored) return { token: stored, source: "keychain" };
  return { token: null, source: "none" };
}
```

- [ ] **Step 4: Run test, verify pass** — PASS.

- [ ] **Step 5: Commit**

```bash
git add src/auth/resolver.ts src/auth/resolver.test.ts
git commit -m "feat: token resolver (flag -> env -> keychain)"
```

---

## Task 8: auth/mask.ts

**Files:**
- Create: `src/auth/mask.ts`
- Test: `src/auth/mask.test.ts`

- [ ] **Step 1: Write the failing test** — `src/auth/mask.test.ts`

```ts
import { describe, it, expect } from "vitest";
import { maskToken } from "./mask.js";

describe("maskToken", () => {
  it("shows only the last 4 chars", () => {
    expect(maskToken("abcdefghij")).toBe("xxxxxxghij");
  });
  it("returns 'none' for empty", () => {
    expect(maskToken("")).toBe("none");
  });
});
```

- [ ] **Step 2: Run test, verify it fails** — FAIL.

- [ ] **Step 3: Write `src/auth/mask.ts`**

```ts
export function maskToken(token: string): string {
  if (!token) return "none";
  const last4 = token.slice(-4);
  const masked = token.slice(0, -4).replace(/[^-]/g, "x");
  return masked + last4;
}
```

- [ ] **Step 4: Run test, verify pass** — PASS.

- [ ] **Step 5: Commit**

```bash
git add src/auth/mask.ts src/auth/mask.test.ts
git commit -m "feat: token masking for display"
```

---

## Task 9: auth/login.ts (probe the live login first)

**Files:**
- Create: `src/auth/login.ts`
- Test: `src/auth/login.test.ts`
- Modify (only if probe disagrees): `src/client/http.ts` (`AUTH_SCHEME` constant)

> **Resolves spec known-unknowns #1 and #2.** This task pins the token field name and the header scheme against the real API. Do the probe before writing the implementation.

- [ ] **Step 1: Probe the real login response shape**

You need a throwaway or real Archidekt account. Run (substitute real creds; this is the ONE live login during the build):
```bash
curl -s -X POST "https://archidekt.com/api/rest-auth/login/" \
  -H "content-type: application/json" \
  -d '{"username":"<USER>","password":"<PASS>"}' | head -c 600
```
Record the JSON. Note the **token field name** (commonly `token` or `key`) and whether it is a JWT (three dot-separated base64 segments → may expire). Then confirm the header scheme by hitting an authed endpoint:
```bash
TOKEN="<token-from-above>"
# Try Bearer first:
curl -s -o /dev/null -w "Bearer:%{http_code}\n" -H "authorization: Bearer $TOKEN" \
  "https://archidekt.com/api/decks/v3/?owner=me&pageSize=1"
curl -s -o /dev/null -w "Token:%{http_code}\n"  -H "authorization: Token $TOKEN" \
  "https://archidekt.com/api/decks/v3/?owner=me&pageSize=1"
```
Whichever returns 200 is the scheme. If `Token` wins, change `AUTH_SCHEME` in `src/client/http.ts` from `"Bearer"` to `"Token"` and commit that one-line change with message `fix: pin auth header scheme to Token`. If the token is a JWT that expires, note it for a future refresh task — do NOT build refresh now (YAGNI); the spec permits adding it later.

Set the constant `TOKEN_FIELD` in Step 3 to the observed field name (default `"token"`).

- [ ] **Step 2: Write the failing test** — `src/auth/login.test.ts`

```ts
import { describe, it, expect, vi } from "vitest";
import { login } from "./login.js";
import { ArchidektError } from "../errors.js";

function res(status: number, body: unknown) {
  return { status, text: async () => JSON.stringify(body) } as Response;
}

describe("login", () => {
  it("returns the token from a successful login", async () => {
    const fetchFn = vi.fn(async () => res(200, { token: "secret-tok" }));
    const tok = await login({ username: "u", password: "p", fetchFn: fetchFn as unknown as typeof fetch });
    expect(tok).toBe("secret-tok");
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toContain("/rest-auth/login/");
    expect((init as RequestInit).method).toBe("POST");
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ username: "u", password: "p" });
  });

  it("throws AUTH_INVALID on 400 bad credentials", async () => {
    const fetchFn = vi.fn(async () => res(400, { non_field_errors: ["Unable to log in"] }));
    await expect(
      login({ username: "u", password: "x", fetchFn: fetchFn as unknown as typeof fetch }),
    ).rejects.toMatchObject({ code: "AUTH_INVALID" });
  });

  it("throws SCHEMA when the token field is absent", async () => {
    const fetchFn = vi.fn(async () => res(200, { nope: 1 }));
    await expect(
      login({ username: "u", password: "p", fetchFn: fetchFn as unknown as typeof fetch }),
    ).rejects.toBeInstanceOf(ArchidektError);
  });
});
```

- [ ] **Step 3: Write `src/auth/login.ts`** (set `TOKEN_FIELD` to the value observed in Step 1)

```ts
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
```

- [ ] **Step 4: Run test, verify pass** — `npx vitest run src/auth/login.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/auth/login.ts src/auth/login.test.ts
git commit -m "feat: credential login returning bearer token"
```

---

## Task 10: cli/_utils.ts (runWithHttp with optional auth)

**Files:**
- Create: `src/cli/_utils.ts`
- Test: `src/cli/_utils.test.ts`

- [ ] **Step 1: Write the failing test** — `src/cli/_utils.test.ts`

```ts
import { describe, it, expect, vi } from "vitest";
import { Command } from "commander";
import { runWithHttp } from "./_utils.js";
import type { TokenStore } from "../auth/token-store.js";

const emptyStore: TokenStore = { get: async () => null, set: async () => {}, clear: async () => {} };

function program(): Command {
  const p = new Command();
  p.option("--pretty").option("--json").option("--token <t>").option("--timeout <ms>");
  p.parse(["node", "archidekt"]);
  return p;
}

describe("runWithHttp", () => {
  it("runs unauthenticated when requireAuth is false", async () => {
    let out = "";
    const fetchFn = vi.fn(async () => ({ status: 200, text: async () => JSON.stringify({ ok: 1 }) }) as Response);
    await runWithHttp(
      { program: program(), tag: "t", deps: { stdout: (s) => (out += s), fetchFn, store: emptyStore }, requireAuth: false },
      (http) => http.request({ method: "GET", path: "/x/" }),
    );
    expect(JSON.parse(out)).toEqual({ ok: 1 });
  });

  it("emits AUTH_MISSING (no fetch) when requireAuth and no token", async () => {
    let err = "";
    const fetchFn = vi.fn();
    process.exitCode = 0;
    await runWithHttp(
      { program: program(), tag: "t", deps: { stderr: (s) => (err += s), fetchFn, store: emptyStore }, requireAuth: true },
      async () => ({}),
    );
    expect(JSON.parse(err).error.code).toBe("AUTH_MISSING");
    expect(fetchFn).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(2);
    process.exitCode = 0;
  });
});
```

- [ ] **Step 2: Run test, verify it fails** — FAIL.

- [ ] **Step 3: Write `src/cli/_utils.ts`**

```ts
import type { Command } from "commander";
import { createHttpClient, type HttpClient } from "../client/http.js";
import { createTokenStore, type TokenStore } from "../auth/token-store.js";
import { resolveToken } from "../auth/resolver.js";
import { writeData, writeError, type OutputMode } from "../output.js";
import { exitCodeFor, ArchidektError } from "../errors.js";

export interface CliDeps {
  stdout?: (s: string) => void;
  stderr?: (s: string) => void;
  fetchFn?: typeof fetch;
  store?: TokenStore;
}

export function outputMode(program: Command): OutputMode {
  return program.opts().pretty ? "pretty" : "json";
}

export interface RunOpts {
  program: Command;
  tag: string;
  deps: CliDeps;
  /** When true, a missing token short-circuits to AUTH_MISSING before any request. */
  requireAuth?: boolean;
}

export async function runWithHttp<T>(opts: RunOpts, fn: (http: HttpClient) => Promise<T>): Promise<void> {
  const stdout = opts.deps.stdout ?? ((s) => process.stdout.write(s));
  const stderr = opts.deps.stderr ?? ((s) => process.stderr.write(s));
  const mode = outputMode(opts.program);
  try {
    const flags = opts.program.opts() as { token?: string; timeout?: string };
    const store = opts.deps.store ?? createTokenStore();
    const resolved = await resolveToken({ flag: flags.token, store });
    if (opts.requireAuth && !resolved.token) {
      throw new ArchidektError(
        "AUTH_MISSING",
        "This command needs auth. Run `archidekt auth login` or set ARCHIDEKT_TOKEN.",
      );
    }
    const http = createHttpClient({
      token: resolved.token ?? undefined,
      fetchFn: opts.deps.fetchFn,
      timeoutMs: flags.timeout ? Number(flags.timeout) : undefined,
    });
    const data = await fn(http);
    writeData(data, { mode, writer: stdout, prettyTag: opts.tag });
  } catch (err) {
    writeError(err, { mode, writer: stderr });
    process.exitCode = err instanceof ArchidektError ? exitCodeFor(err.code) : 1;
  }
}
```

- [ ] **Step 4: Run test, verify pass** — PASS.

- [ ] **Step 5: Commit**

```bash
git add src/cli/_utils.ts src/cli/_utils.test.ts
git commit -m "feat: runWithHttp with optional/required auth"
```

---

## Task 11: cli/_body.ts

**Files:**
- Create: `src/cli/_body.ts`
- Test: `src/cli/_body.test.ts`

- [ ] **Step 1: Write the failing test** — `src/cli/_body.test.ts`

```ts
import { describe, it, expect } from "vitest";
import { writeFileSync, rmSync } from "node:fs";
import { readBody, emitSchema, requireFile } from "./_body.js";
import { ArchidektError } from "../errors.js";

describe("readBody", () => {
  it("parses a JSON file", async () => {
    const p = "/tmp/archidekt-body-test.json";
    writeFileSync(p, JSON.stringify({ a: 1 }));
    expect(await readBody(p)).toEqual({ a: 1 });
    rmSync(p);
  });

  it("throws VALIDATION on bad JSON", async () => {
    const p = "/tmp/archidekt-bad.json";
    writeFileSync(p, "{not json");
    await expect(readBody(p)).rejects.toMatchObject({ code: "VALIDATION" });
    rmSync(p);
  });
});

describe("emitSchema", () => {
  it("writes the example to stdout dep", () => {
    let out = "";
    emitSchema({ ex: true }, { stdout: (s) => (out += s) });
    expect(JSON.parse(out)).toEqual({ ex: true });
  });
});

describe("requireFile", () => {
  it("returns true when file is present", () => {
    expect(requireFile({ file: "x.json" }, {})).toBe(true);
  });
  it("returns false and writes an error when absent", () => {
    let err = "";
    process.exitCode = 0;
    expect(requireFile({}, { stderr: (s) => (err += s) })).toBe(false);
    expect(JSON.parse(err).error.code).toBe("VALIDATION");
    process.exitCode = 0;
  });
});

void ArchidektError;
```

- [ ] **Step 2: Run test, verify it fails** — FAIL.

- [ ] **Step 3: Write `src/cli/_body.ts`** (identical shape to hevy, `ArchidektError`)

```ts
import { readFile } from "node:fs/promises";
import { ArchidektError, exitCodeFor } from "../errors.js";
import { writeError } from "../output.js";
import type { CliDeps } from "./_utils.js";

export async function readBody(file: string): Promise<unknown> {
  const text = file === "-" ? await readAllStdin() : await readFile(file, "utf8");
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new ArchidektError("VALIDATION", `Invalid JSON in ${file === "-" ? "stdin" : file}`, {
      details: err instanceof Error ? err.message : String(err),
    });
  }
}

export function emitSchema(example: unknown, deps: CliDeps): void {
  const stdout = deps.stdout ?? ((s) => process.stdout.write(s));
  stdout(JSON.stringify(example, null, 2) + "\n");
}

export function requireFile(opts: { file?: string }, deps: CliDeps): boolean {
  if (opts.file) return true;
  const stderr = deps.stderr ?? ((s) => process.stderr.write(s));
  writeError(
    new ArchidektError("VALIDATION", "Required: --file <path> (or use --schema to print an example)"),
    { mode: "json", writer: stderr },
  );
  process.exitCode = exitCodeFor("VALIDATION");
  return false;
}

export function requirePositional(name: string, deps: CliDeps): void {
  const stderr = deps.stderr ?? ((s) => process.stderr.write(s));
  writeError(new ArchidektError("VALIDATION", `Required positional argument: <${name}>`), {
    mode: "json",
    writer: stderr,
  });
  process.exitCode = exitCodeFor("VALIDATION");
}

async function readAllStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}
```

- [ ] **Step 4: Run test, verify pass** — PASS.

- [ ] **Step 5: Commit**

```bash
git add src/cli/_body.ts src/cli/_body.test.ts
git commit -m "feat: shared mutation body plumbing"
```

---

## Task 12: cards (schema + client + cli) — public vertical slice

**Files:**
- Create: `src/schemas/card.ts`, `src/client/cards.ts`, `src/client/cards.test.ts`, `src/cli/cards.ts`

> Card search confirmed live: `GET /cards/v2/?name=…&pageSize=…` → DRF envelope. `cards get <id>` uses `GET /cards/v2/?...` is wrong for a single id; confirm the id path in Step 0.

- [ ] **Step 0: Confirm the card-by-id path**

Run:
```bash
ID=$(curl -s "https://archidekt.com/api/cards/v2/?name=island&pageSize=1" | python3 -c "import sys,json;print(json.load(sys.stdin)['results'][0]['id'])")
curl -s -o /dev/null -w "byid:%{http_code}\n" "https://archidekt.com/api/cards/v2/$ID/"
```
If `byid` is 200, use path `/cards/v2/${id}/`. If 404, fall back to `cards.get` querying `/cards/v2/?...` is not viable — instead drop `cards get` to a search-by-uid: keep `get` implemented as `search({ name })`-style only if a direct id path exists. **Default assumption for Step 3:** `/cards/v2/${id}/` works; adjust the one path string if the probe says otherwise.

- [ ] **Step 1: Write the failing client test** — `src/client/cards.test.ts`

```ts
import { describe, it, expect, vi } from "vitest";
import { cards } from "./cards.js";
import type { HttpClient } from "./http.js";

function httpReturning(payload: unknown): { http: HttpClient; calls: any[] } {
  const calls: any[] = [];
  const http: HttpClient = {
    request: vi.fn(async (req) => {
      calls.push(req);
      return payload;
    }),
  };
  return { http, calls };
}

describe("cards.search", () => {
  it("hits /cards/v2/ with name + pageSize and parses the envelope", async () => {
    const { http, calls } = httpReturning({
      count: 1,
      next: null,
      results: [{ id: 9, displayName: "Island", rarity: "common" }],
    });
    const r = await cards.search(http, { name: "island", pageSize: 1 });
    expect(r.results[0].displayName).toBe("Island");
    expect(calls[0]).toMatchObject({ method: "GET", path: "/cards/v2/", query: { name: "island", pageSize: 1 } });
  });
});

describe("cards.get", () => {
  it("fetches a single card by id", async () => {
    const { http, calls } = httpReturning({ id: 9, displayName: "Island" });
    const r = await cards.get(http, "9");
    expect(r.displayName).toBe("Island");
    expect(calls[0]).toMatchObject({ method: "GET", path: "/cards/v2/9/" });
  });
});
```

- [ ] **Step 2: Run test, verify it fails** — FAIL.

- [ ] **Step 3: Write `src/schemas/card.ts`**

```ts
import { z } from "zod";
import { paginated } from "./common.js";

/** Loose by design — Archidekt cards carry dozens of fields and drift. */
export const card = z
  .object({
    id: z.number(),
    uid: z.string().optional(),
    displayName: z.string().optional(),
    collectorNumber: z.string().optional(),
    rarity: z.string().optional(),
    edition: z.object({}).passthrough().optional(),
    oracleCard: z.object({}).passthrough().optional(),
    prices: z.object({}).passthrough().optional(),
  })
  .passthrough();

export type Card = z.infer<typeof card>;

export const cardSearchResponse = paginated(card);
```

- [ ] **Step 4: Write `src/client/cards.ts`** (use the id path confirmed in Step 0)

```ts
import type { HttpClient } from "./http.js";
import { card, cardSearchResponse } from "../schemas/card.js";
import { parse } from "./_parse.js";

export interface CardSearchArgs {
  name?: string;
  set?: string;
  colors?: string;
  type?: string;
  oracle?: string;
  pageSize?: number;
  page?: number;
}

export const cards = {
  async search(http: HttpClient, args: CardSearchArgs = {}) {
    const data = await http.request({
      method: "GET",
      path: "/cards/v2/",
      query: {
        name: args.name,
        set: args.set,
        colors: args.colors,
        type: args.type,
        oracleText: args.oracle,
        pageSize: args.pageSize,
        page: args.page,
      },
    });
    return parse(cardSearchResponse, data);
  },

  async get(http: HttpClient, id: string) {
    const data = await http.request({ method: "GET", path: `/cards/v2/${id}/` });
    return parse(card, data);
  },
};
```

- [ ] **Step 5: Run client test, verify pass** — `npx vitest run src/client/cards.test.ts` → PASS.

- [ ] **Step 6: Write `src/cli/cards.ts`**

```ts
import { Command } from "commander";
import { cards } from "../client/cards.js";
import { runWithHttp, type CliDeps } from "./_utils.js";

export function registerCards(program: Command, deps: CliDeps = {}): void {
  const cmd = program.command("cards").description("MTG card database");

  cmd
    .command("search")
    .option("--name <q>", "name substring")
    .option("--set <code>", "edition/set code")
    .option("--colors <c>", "color identity, e.g. WUBRG")
    .option("--type <t>", "type line substring")
    .option("--oracle <t>", "oracle text substring")
    .option("--page <n>", "page number", "1")
    .option("--page-size <n>", "items per page", "20")
    .action((opts) =>
      runWithHttp({ program, tag: "cards.search", deps, requireAuth: false }, (http) =>
        cards.search(http, {
          name: opts.name,
          set: opts.set,
          colors: opts.colors,
          type: opts.type,
          oracle: opts.oracle,
          page: Number(opts.page),
          pageSize: Number(opts.pageSize),
        }),
      ),
    );

  cmd
    .command("get <id>")
    .action((id) =>
      runWithHttp({ program, tag: "cards.get", deps, requireAuth: false }, (http) => cards.get(http, id)),
    );
}
```

- [ ] **Step 7: Commit**

```bash
git add src/schemas/card.ts src/client/cards.ts src/client/cards.test.ts src/cli/cards.ts
git commit -m "feat: card search and get"
```

---

## Task 13: decks read (schema + client + cli get/search)

**Files:**
- Create: `src/schemas/deck.ts`, `src/client/decks.ts`, `src/client/decks.test.ts`, `src/cli/decks.ts`

> Confirmed live: `GET /decks/{id}/` (200), `GET /decks/v3/?…` (200, DRF envelope).

- [ ] **Step 1: Write the failing client test** — `src/client/decks.test.ts`

```ts
import { describe, it, expect, vi } from "vitest";
import { decks } from "./decks.js";
import type { HttpClient } from "./http.js";

function httpReturning(payload: unknown) {
  const calls: any[] = [];
  const http: HttpClient = {
    request: vi.fn(async (req) => {
      calls.push(req);
      return payload;
    }),
  };
  return { http, calls };
}

describe("decks.get", () => {
  it("fetches a deck by id", async () => {
    const { http, calls } = httpReturning({ id: 1, name: "Test", categories: [], cards: [] });
    const r = await decks.get(http, "1");
    expect(r.name).toBe("Test");
    expect(calls[0]).toMatchObject({ method: "GET", path: "/decks/1/" });
  });
});

describe("decks.search", () => {
  it("hits /decks/v3/ with filters mapped to params", async () => {
    const { http, calls } = httpReturning({ count: 0, next: null, results: [] });
    await decks.search(http, { owner: "bob", format: 3, colors: "WU", orderBy: "-createdAt", pageSize: 5 });
    expect(calls[0]).toMatchObject({
      method: "GET",
      path: "/decks/v3/",
      query: { owner: "bob", formats: 3, colors: "WU", orderBy: "-createdAt", pageSize: 5 },
    });
  });
});
```

- [ ] **Step 2: Run test, verify it fails** — FAIL.

- [ ] **Step 3: Write `src/schemas/deck.ts`** (read schema loose; write body + example added in Task 14)

```ts
import { z } from "zod";
import { paginated, userStub } from "./common.js";

export const deck = z
  .object({
    id: z.number(),
    name: z.string().optional(),
    deckFormat: z.number().nullable().optional(),
    description: z.string().nullable().optional(),
    private: z.boolean().optional(),
    owner: userStub.optional(),
    categories: z.array(z.object({}).passthrough()).optional(),
    cards: z.array(z.object({}).passthrough()).optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .passthrough();

export type Deck = z.infer<typeof deck>;

/** Search returns lighter deck rows; keep it loose. */
export const deckSearchResponse = paginated(z.object({ id: z.number() }).passthrough());
```

- [ ] **Step 4: Write `src/client/decks.ts`** (read methods only for now)

```ts
import type { HttpClient } from "./http.js";
import { deck, deckSearchResponse } from "../schemas/deck.js";
import { parse } from "./_parse.js";

export interface DeckSearchArgs {
  owner?: string;
  format?: number;
  colors?: string;
  commander?: string;
  orderBy?: string;
  descending?: boolean;
  page?: number;
  pageSize?: number;
}

export const decks = {
  async get(http: HttpClient, id: string) {
    const data = await http.request({ method: "GET", path: `/decks/${id}/` });
    return parse(deck, data);
  },

  async search(http: HttpClient, args: DeckSearchArgs = {}) {
    const data = await http.request({
      method: "GET",
      path: "/decks/v3/",
      query: {
        owner: args.owner,
        formats: args.format,
        colors: args.colors,
        commanders: args.commander,
        orderBy: args.orderBy,
        descending: args.descending,
        page: args.page,
        pageSize: args.pageSize,
      },
    });
    return parse(deckSearchResponse, data);
  },
};
```

- [ ] **Step 5: Run client test, verify pass** — PASS.

- [ ] **Step 6: Write `src/cli/decks.ts`** (read commands only; write commands appended in Task 14)

```ts
import { Command } from "commander";
import { decks } from "../client/decks.js";
import { runWithHttp, type CliDeps } from "./_utils.js";

export function registerDecks(program: Command, deps: CliDeps = {}): void {
  const cmd = program.command("decks").description("Archidekt decks");

  cmd
    .command("get <id>")
    .action((id) =>
      runWithHttp({ program, tag: "decks.get", deps, requireAuth: false }, (http) => decks.get(http, id)),
    );

  cmd
    .command("search")
    .option("--owner <user>", "owner username")
    .option("--format <n>", "deck format id")
    .option("--colors <c>", "color identity, e.g. WU")
    .option("--commander <name>", "commander name")
    .option("--order-by <field>", "sort field, e.g. -createdAt")
    .option("--descending", "sort descending")
    .option("--page <n>", "page number", "1")
    .option("--page-size <n>", "items per page", "20")
    .action((opts) =>
      runWithHttp({ program, tag: "decks.search", deps, requireAuth: false }, (http) =>
        decks.search(http, {
          owner: opts.owner,
          format: opts.format ? Number(opts.format) : undefined,
          colors: opts.colors,
          commander: opts.commander,
          orderBy: opts.orderBy,
          descending: opts.descending ? true : undefined,
          page: Number(opts.page),
          pageSize: Number(opts.pageSize),
        }),
      ),
    );
}
```

- [ ] **Step 7: Commit**

```bash
git add src/schemas/deck.ts src/client/decks.ts src/client/decks.test.ts src/cli/decks.ts
git commit -m "feat: deck get and search (read)"
```

---

## Task 14: decks write (create / update / delete)

**Files:**
- Modify: `src/schemas/deck.ts` (add `deckBody` + `deckBodyExample`)
- Modify: `src/client/decks.ts` (add `create`/`update`/`delete`)
- Modify: `src/client/decks.test.ts` (add write tests)
- Modify: `src/cli/decks.ts` (add write commands)

> **Resolves spec known-unknown #3 for decks.** Probe the write paths before finalizing. Archidekt deck mutation endpoints are unofficial; default assumption: `POST /decks/`, `PATCH /decks/{id}/`, `DELETE /decks/{id}/`. Confirm in Step 0; if the API rejects, record the actual verb/path and adjust the three strings.

- [ ] **Step 0: Probe write endpoints (needs a token from Task 9)**

```bash
TOKEN="<token>"
# Inspect required create fields via OPTIONS (DRF often exposes them):
curl -s -X OPTIONS -H "authorization: Bearer $TOKEN" "https://archidekt.com/api/decks/" | head -c 800
```
Note the writable fields (commonly `name`, `deckFormat`, `private`, `description`). Use them to shape `deckBodyExample`. If create is not `POST /decks/`, record the actual path. Do NOT leave create untested — if no write path exists for an account, mark deck-write commands as returning the server's error verbatim (the contract already surfaces `VALIDATION`/`HTTP`).

- [ ] **Step 1: Add the failing write tests** to `src/client/decks.test.ts`

```ts
import { decks as decksW } from "./decks.js";

describe("decks.create", () => {
  it("POSTs the body to /decks/", async () => {
    const calls: any[] = [];
    const http = { request: async (req: any) => (calls.push(req), { id: 42, name: "New" }) } as any;
    const r = await decksW.create(http, { name: "New", deckFormat: 3, private: false });
    expect(r.id).toBe(42);
    expect(calls[0]).toMatchObject({ method: "POST", path: "/decks/", body: { name: "New", deckFormat: 3, private: false } });
  });
});

describe("decks.update", () => {
  it("PATCHes /decks/{id}/", async () => {
    const calls: any[] = [];
    const http = { request: async (req: any) => (calls.push(req), { id: 42, name: "Renamed" }) } as any;
    await decksW.update(http, "42", { name: "Renamed" });
    expect(calls[0]).toMatchObject({ method: "PATCH", path: "/decks/42/", body: { name: "Renamed" } });
  });
});

describe("decks.remove", () => {
  it("DELETEs /decks/{id}/ and returns a confirmation", async () => {
    const calls: any[] = [];
    const http = { request: async (req: any) => (calls.push(req), null) } as any;
    const r = await decksW.remove(http, "42");
    expect(r).toEqual({ deleted: "42" });
    expect(calls[0]).toMatchObject({ method: "DELETE", path: "/decks/42/" });
  });
});
```

- [ ] **Step 2: Run test, verify the new tests fail** — `npx vitest run src/client/decks.test.ts` → FAIL (no `create`/`update`/`remove`).

- [ ] **Step 3: Add write schema to `src/schemas/deck.ts`**

Append:
```ts
export const deckBody = z
  .object({
    name: z.string(),
    deckFormat: z.number().optional(),
    description: z.string().optional(),
    private: z.boolean().optional(),
  })
  .passthrough();

export type DeckBody = z.infer<typeof deckBody>;

export const deckBodyExample: DeckBody = {
  name: "My New Deck",
  deckFormat: 3,
  description: "",
  private: false,
};
```

- [ ] **Step 4: Add write methods to `src/client/decks.ts`** (extend the `decks` object)

```ts
  async create(http: HttpClient, body: unknown) {
    const parsed = deckBody.parse(body);
    const data = await http.request({ method: "POST", path: "/decks/", body: parsed });
    return parse(deck, data);
  },

  async update(http: HttpClient, id: string, body: unknown) {
    const parsed = deckBody.partial().parse(body);
    const data = await http.request({ method: "PATCH", path: `/decks/${id}/`, body: parsed });
    return parse(deck, data);
  },

  async remove(http: HttpClient, id: string) {
    await http.request({ method: "DELETE", path: `/decks/${id}/` });
    return { deleted: id };
  },
```
Add the import at the top of `src/client/decks.ts`:
```ts
import { deck, deckBody, deckSearchResponse } from "../schemas/deck.js";
```
(replace the existing `import { deck, deckSearchResponse } ...` line).

- [ ] **Step 5: Run client test, verify pass** — PASS.

- [ ] **Step 6: Add write commands to `src/cli/decks.ts`**

Add imports at top:
```ts
import { readBody, emitSchema, requireFile, requirePositional } from "./_body.js";
import { deckBodyExample } from "../schemas/deck.js";
```
Add inside `registerDecks`, after the `search` command:
```ts
  cmd
    .command("create")
    .option("--file <path>", "JSON body file, or `-` for stdin")
    .option("--schema", "print a minimal JSON body and exit")
    .action(async (opts) => {
      if (opts.schema) return emitSchema(deckBodyExample, deps);
      if (!requireFile(opts, deps)) return;
      const body = await readBody(opts.file);
      await runWithHttp({ program, tag: "decks.create", deps, requireAuth: true }, (http) =>
        decks.create(http, body),
      );
    });

  cmd
    .command("update [id]")
    .option("--file <path>", "JSON body file, or `-` for stdin")
    .option("--schema", "print a minimal JSON body and exit")
    .action(async (id, opts) => {
      if (opts.schema) return emitSchema(deckBodyExample, deps);
      if (!id) return requirePositional("id", deps);
      if (!requireFile(opts, deps)) return;
      const body = await readBody(opts.file);
      await runWithHttp({ program, tag: "decks.update", deps, requireAuth: true }, (http) =>
        decks.update(http, id, body),
      );
    });

  cmd
    .command("delete <id>")
    .action((id) =>
      runWithHttp({ program, tag: "decks.delete", deps, requireAuth: true }, (http) => decks.remove(http, id)),
    );
```

- [ ] **Step 7: Run full deck tests, verify pass** — `npx vitest run src/client/decks.test.ts` → PASS.

- [ ] **Step 8: Commit**

```bash
git add src/schemas/deck.ts src/client/decks.ts src/client/decks.test.ts src/cli/decks.ts
git commit -m "feat: deck create/update/delete"
```

---

## Task 15: user (schema + client + cli)

**Files:**
- Create: `src/schemas/user.ts`, `src/client/user.ts`, `src/client/user.test.ts`, `src/cli/user.ts`

> **Resolves spec known-unknown #4 for user.** Probe the "current user" and "by username" endpoints first.

- [ ] **Step 0: Probe user endpoints**

```bash
TOKEN="<token>"
curl -s -o /dev/null -w "me:%{http_code}\n"   -H "authorization: Bearer $TOKEN" "https://archidekt.com/api/users/me/"
curl -s -o /dev/null -w "byname:%{http_code}\n" "https://archidekt.com/api/users/<someUsername>/"
```
Record which return 200. **Default assumption for Step 3:** current user = `GET /users/me/`, named user = `GET /users/{username}/`. If the real paths differ (e.g. `/accounts/`), change the two path strings only.

- [ ] **Step 1: Write the failing client test** — `src/client/user.test.ts`

```ts
import { describe, it, expect, vi } from "vitest";
import { userClient } from "./user.js";
import type { HttpClient } from "./http.js";

describe("userClient", () => {
  it("info() fetches the current user", async () => {
    const calls: any[] = [];
    const http: HttpClient = { request: vi.fn(async (req) => (calls.push(req), { id: 1, username: "me" })) };
    const r = await userClient.info(http);
    expect(r.username).toBe("me");
    expect(calls[0]).toMatchObject({ method: "GET", path: "/users/me/" });
  });

  it("byName() fetches a named user", async () => {
    const calls: any[] = [];
    const http: HttpClient = { request: vi.fn(async (req) => (calls.push(req), { id: 2, username: "bob" })) };
    const r = await userClient.byName(http, "bob");
    expect(r.username).toBe("bob");
    expect(calls[0]).toMatchObject({ method: "GET", path: "/users/bob/" });
  });
});
```

- [ ] **Step 2: Run test, verify it fails** — FAIL.

- [ ] **Step 3: Write `src/schemas/user.ts`**

```ts
import { z } from "zod";

export const user = z
  .object({
    id: z.number().optional(),
    username: z.string().optional(),
    avatar: z.string().nullable().optional(),
  })
  .passthrough();

export type User = z.infer<typeof user>;
```

- [ ] **Step 4: Write `src/client/user.ts`** (use paths confirmed in Step 0)

```ts
import type { HttpClient } from "./http.js";
import { user } from "../schemas/user.js";
import { parse } from "./_parse.js";

export const userClient = {
  async info(http: HttpClient) {
    const data = await http.request({ method: "GET", path: "/users/me/" });
    return parse(user, data);
  },

  async byName(http: HttpClient, username: string) {
    const data = await http.request({ method: "GET", path: `/users/${username}/` });
    return parse(user, data);
  },
};
```

- [ ] **Step 5: Run client test, verify pass** — PASS.

- [ ] **Step 6: Write `src/cli/user.ts`**

```ts
import { Command } from "commander";
import { userClient } from "../client/user.js";
import { runWithHttp, type CliDeps } from "./_utils.js";

export function registerUser(program: Command, deps: CliDeps = {}): void {
  const cmd = program.command("user").description("Archidekt user profiles");

  cmd
    .command("info [username]")
    .description("named user, or the logged-in user when omitted")
    .action((username) =>
      runWithHttp(
        { program, tag: "user.info", deps, requireAuth: !username },
        (http) => (username ? userClient.byName(http, username) : userClient.info(http)),
      ),
    );
}
```

- [ ] **Step 7: Commit**

```bash
git add src/schemas/user.ts src/client/user.ts src/client/user.test.ts src/cli/user.ts
git commit -m "feat: user info (current + by username)"
```

---

## Task 16: cli/auth.ts (login / status / logout)

**Files:**
- Create: `src/cli/auth.ts`
- Test: `src/cli/auth.test.ts`

- [ ] **Step 1: Write the failing test** — `src/cli/auth.test.ts`

```ts
import { describe, it, expect, vi } from "vitest";
import { Command } from "commander";
import { registerAuth } from "./auth.js";
import type { TokenStore } from "../auth/token-store.js";

function makeProgram(deps: Parameters<typeof registerAuth>[1]) {
  const p = new Command();
  p.exitOverride();
  p.option("--pretty").option("--json").option("--token <t>");
  registerAuth(p, deps);
  return p;
}

describe("auth status", () => {
  it("reports source none and reachable false when no token", async () => {
    let out = "";
    const store: TokenStore = { get: async () => null, set: async () => {}, clear: async () => {} };
    const p = makeProgram({ stdout: (s) => (out += s), store });
    await p.parseAsync(["node", "archidekt", "auth", "status"]);
    const parsed = JSON.parse(out);
    expect(parsed.source).toBe("none");
    expect(parsed.reachable).toBe(false);
  });
});

describe("auth login", () => {
  it("stores the token returned by login()", async () => {
    let set = "";
    const store: TokenStore = { get: async () => null, set: async (t) => { set = t; }, clear: async () => {} };
    const fetchFn = vi.fn(async () => ({ status: 200, text: async () => JSON.stringify({ token: "TK" }) }) as Response);
    const p = makeProgram({
      store,
      fetchFn,
      stderr: () => {},
      promptCredentials: async () => ({ username: "u", password: "p" }),
    });
    await p.parseAsync(["node", "archidekt", "auth", "login"]);
    expect(set).toBe("TK");
  });
});

describe("auth logout", () => {
  it("clears the store", async () => {
    let cleared = false;
    const store: TokenStore = { get: async () => "x", set: async () => {}, clear: async () => { cleared = true; } };
    const p = makeProgram({ store, stderr: () => {} });
    await p.parseAsync(["node", "archidekt", "auth", "logout"]);
    expect(cleared).toBe(true);
  });
});
```

- [ ] **Step 2: Run test, verify it fails** — FAIL.

- [ ] **Step 3: Write `src/cli/auth.ts`**

```ts
import { Command } from "commander";
import { createHttpClient } from "../client/http.js";
import { createTokenStore, type TokenStore } from "../auth/token-store.js";
import { resolveToken } from "../auth/resolver.js";
import { maskToken } from "../auth/mask.js";
import { login } from "../auth/login.js";
import { userClient } from "../client/user.js";
import { ArchidektError, exitCodeFor } from "../errors.js";
import { writeData, writeError } from "../output.js";
import { outputMode } from "./_utils.js";

export interface AuthDeps {
  stdout?: (s: string) => void;
  stderr?: (s: string) => void;
  fetchFn?: typeof fetch;
  store?: TokenStore;
  promptCredentials?: () => Promise<{ username: string; password: string }>;
}

export function registerAuth(program: Command, deps: AuthDeps = {}): void {
  const stdout = deps.stdout ?? ((s) => process.stdout.write(s));
  const stderr = deps.stderr ?? ((s) => process.stderr.write(s));
  const getStore = () => deps.store ?? createTokenStore();

  const auth = program.command("auth").description("authentication");

  auth
    .command("status")
    .description("show resolved token source and reachability")
    .action(async () => {
      const mode = outputMode(program);
      try {
        const flags = program.opts() as { token?: string };
        const resolved = await resolveToken({ flag: flags.token, store: getStore() });
        let reachable = false;
        let info: unknown = null;
        if (resolved.token) {
          try {
            const http = createHttpClient({ token: resolved.token, fetchFn: deps.fetchFn });
            info = await userClient.info(http);
            reachable = true;
          } catch {
            reachable = false;
          }
        }
        writeData(
          { source: resolved.source, token_masked: resolved.token ? maskToken(resolved.token) : null, user: info, reachable },
          { mode, writer: stdout },
        );
        if (resolved.source === "none") process.exitCode = exitCodeFor("AUTH_MISSING");
      } catch (err) {
        writeError(err, { mode, writer: stderr });
        process.exitCode = err instanceof ArchidektError ? exitCodeFor(err.code) : 1;
      }
    });

  auth
    .command("login")
    .description("log in with username + password; stores the token in the OS keychain")
    .action(async () => {
      const mode = outputMode(program);
      try {
        const creds = deps.promptCredentials
          ? await deps.promptCredentials()
          : await defaultPromptCredentials(stderr);
        const token = await login({ username: creds.username, password: creds.password, fetchFn: deps.fetchFn });
        await getStore().set(token);
        stderr(`Logged in as ${creds.username}\n`);
      } catch (err) {
        writeError(err, { mode, writer: stderr });
        process.exitCode = err instanceof ArchidektError ? exitCodeFor(err.code) : 1;
      }
    });

  auth
    .command("logout")
    .description("remove the stored token from the OS keychain")
    .action(async () => {
      const mode = outputMode(program);
      try {
        await getStore().clear();
        stderr("Logged out\n");
      } catch (err) {
        writeError(err, { mode, writer: stderr });
        process.exitCode = err instanceof ArchidektError ? exitCodeFor(err.code) : 1;
      }
    });
}

async function defaultPromptCredentials(
  stderr: (s: string) => void,
): Promise<{ username: string; password: string }> {
  const readline = await import("node:readline");
  const ask = (q: string, mask: boolean) =>
    new Promise<string>((resolve) => {
      const rl = readline.createInterface({ input: process.stdin, output: process.stderr, terminal: true });
      if (mask) {
        const out = rl as unknown as { _writeToOutput?: (s: string) => void };
        out._writeToOutput = (s: string) => {
          if (s.includes("\n") || s.includes("\r")) process.stderr.write(s);
        };
      }
      rl.question(q, (answer) => {
        rl.close();
        if (mask) stderr("\n");
        resolve(answer.trim());
      });
    });
  const username = await ask("Username: ", false);
  const password = await ask("Password: ", true);
  return { username, password };
}
```

- [ ] **Step 4: Run test, verify pass** — `npx vitest run src/cli/auth.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/cli/auth.ts src/cli/auth.test.ts
git commit -m "feat: auth login/status/logout commands"
```

---

## Task 17: folders (schema + client + cli, read + write)

**Files:**
- Create: `src/schemas/folder.ts`, `src/client/folders.ts`, `src/client/folders.test.ts`, `src/cli/folders.ts`

> **Resolves spec known-unknown #4 for folders.** Probe paths first.

- [ ] **Step 0: Probe folder endpoints**

```bash
TOKEN="<token>"
curl -s -o /dev/null -w "list:%{http_code}\n" -H "authorization: Bearer $TOKEN" "https://archidekt.com/api/decks/folders/"
```
Inspect a 200 body for the list shape (DRF envelope vs bare array) and the writable fields. **Default assumption for Step 3:** list `GET /decks/folders/`, get `GET /decks/folders/{id}/`, create `POST /decks/folders/`, update `PATCH /decks/folders/{id}/`, delete `DELETE /decks/folders/{id}/`, writable field `name` (+ optional `parentFolder`). If the list returns a bare array instead of `{results}`, set `LIST_IS_ARRAY = true` in Step 3.

- [ ] **Step 1: Write the failing client test** — `src/client/folders.test.ts`

```ts
import { describe, it, expect } from "vitest";
import { folders } from "./folders.js";

function http(payload: unknown) {
  const calls: any[] = [];
  return { http: { request: async (req: any) => (calls.push(req), payload) } as any, calls };
}

describe("folders", () => {
  it("list hits /decks/folders/", async () => {
    const { http: h, calls } = http({ count: 0, next: null, results: [] });
    await folders.list(h);
    expect(calls[0]).toMatchObject({ method: "GET", path: "/decks/folders/" });
  });
  it("get hits /decks/folders/{id}/", async () => {
    const { http: h, calls } = http({ id: 5, name: "F" });
    const r = await folders.get(h, "5");
    expect(r.name).toBe("F");
    expect(calls[0]).toMatchObject({ method: "GET", path: "/decks/folders/5/" });
  });
  it("create POSTs the body", async () => {
    const { http: h, calls } = http({ id: 9, name: "New" });
    await folders.create(h, { name: "New" });
    expect(calls[0]).toMatchObject({ method: "POST", path: "/decks/folders/", body: { name: "New" } });
  });
  it("update PATCHes /decks/folders/{id}/", async () => {
    const { http: h, calls } = http({ id: 9, name: "R" });
    await folders.update(h, "9", { name: "R" });
    expect(calls[0]).toMatchObject({ method: "PATCH", path: "/decks/folders/9/", body: { name: "R" } });
  });
  it("remove DELETEs and confirms", async () => {
    const { http: h, calls } = http(null);
    expect(await folders.remove(h, "9")).toEqual({ deleted: "9" });
    expect(calls[0]).toMatchObject({ method: "DELETE", path: "/decks/folders/9/" });
  });
});
```

- [ ] **Step 2: Run test, verify it fails** — FAIL.

- [ ] **Step 3: Write `src/schemas/folder.ts`**

```ts
import { z } from "zod";
import { paginated } from "./common.js";

export const folder = z
  .object({
    id: z.number(),
    name: z.string().optional(),
    parentFolder: z.number().nullable().optional(),
  })
  .passthrough();

export type Folder = z.infer<typeof folder>;

/** Set true in Task 17 Step 0 if the list endpoint returns a bare array. */
export const LIST_IS_ARRAY = false;

export const folderListResponse = LIST_IS_ARRAY ? z.array(folder) : paginated(folder);

export const folderBody = z
  .object({ name: z.string(), parentFolder: z.number().nullable().optional() })
  .passthrough();

export type FolderBody = z.infer<typeof folderBody>;

export const folderBodyExample: FolderBody = { name: "My Folder", parentFolder: null };
```

- [ ] **Step 4: Write `src/client/folders.ts`**

```ts
import type { HttpClient } from "./http.js";
import { folder, folderBody, folderListResponse } from "../schemas/folder.js";
import { parse } from "./_parse.js";

export const folders = {
  async list(http: HttpClient) {
    const data = await http.request({ method: "GET", path: "/decks/folders/" });
    return parse(folderListResponse, data);
  },
  async get(http: HttpClient, id: string) {
    const data = await http.request({ method: "GET", path: `/decks/folders/${id}/` });
    return parse(folder, data);
  },
  async create(http: HttpClient, body: unknown) {
    const parsed = folderBody.parse(body);
    const data = await http.request({ method: "POST", path: "/decks/folders/", body: parsed });
    return parse(folder, data);
  },
  async update(http: HttpClient, id: string, body: unknown) {
    const parsed = folderBody.partial().parse(body);
    const data = await http.request({ method: "PATCH", path: `/decks/folders/${id}/`, body: parsed });
    return parse(folder, data);
  },
  async remove(http: HttpClient, id: string) {
    await http.request({ method: "DELETE", path: `/decks/folders/${id}/` });
    return { deleted: id };
  },
};
```

- [ ] **Step 5: Run client test, verify pass** — PASS.

- [ ] **Step 6: Write `src/cli/folders.ts`**

```ts
import { Command } from "commander";
import { folders } from "../client/folders.js";
import { runWithHttp, type CliDeps } from "./_utils.js";
import { readBody, emitSchema, requireFile, requirePositional } from "./_body.js";
import { folderBodyExample } from "../schemas/folder.js";

export function registerFolders(program: Command, deps: CliDeps = {}): void {
  const cmd = program.command("folders").description("deck folders");

  cmd
    .command("list")
    .action(() =>
      runWithHttp({ program, tag: "folders.list", deps, requireAuth: true }, (http) => folders.list(http)),
    );

  cmd
    .command("get <id>")
    .action((id) =>
      runWithHttp({ program, tag: "folders.get", deps, requireAuth: true }, (http) => folders.get(http, id)),
    );

  cmd
    .command("create")
    .option("--file <path>", "JSON body file, or `-` for stdin")
    .option("--schema", "print a minimal JSON body and exit")
    .action(async (opts) => {
      if (opts.schema) return emitSchema(folderBodyExample, deps);
      if (!requireFile(opts, deps)) return;
      const body = await readBody(opts.file);
      await runWithHttp({ program, tag: "folders.create", deps, requireAuth: true }, (http) =>
        folders.create(http, body),
      );
    });

  cmd
    .command("update [id]")
    .option("--file <path>", "JSON body file, or `-` for stdin")
    .option("--schema", "print a minimal JSON body and exit")
    .action(async (id, opts) => {
      if (opts.schema) return emitSchema(folderBodyExample, deps);
      if (!id) return requirePositional("id", deps);
      if (!requireFile(opts, deps)) return;
      const body = await readBody(opts.file);
      await runWithHttp({ program, tag: "folders.update", deps, requireAuth: true }, (http) =>
        folders.update(http, id, body),
      );
    });

  cmd
    .command("delete <id>")
    .action((id) =>
      runWithHttp({ program, tag: "folders.delete", deps, requireAuth: true }, (http) => folders.remove(http, id)),
    );
}
```

- [ ] **Step 7: Commit**

```bash
git add src/schemas/folder.ts src/client/folders.ts src/client/folders.test.ts src/cli/folders.ts
git commit -m "feat: deck folders read + write"
```

---

## Task 18: collection (schema + client + cli, read + write)

**Files:**
- Create: `src/schemas/collection.ts`, `src/client/collection.ts`, `src/client/collection.test.ts`, `src/cli/collection.ts`

> **Resolves spec known-unknown #4 for collection.** Probe first. The collection is the user's owned cards.

- [ ] **Step 0: Probe collection endpoints**

```bash
TOKEN="<token>"
curl -s -o /dev/null -w "list:%{http_code}\n" -H "authorization: Bearer $TOKEN" "https://archidekt.com/api/collection/?pageSize=1"
```
Inspect a 200 body. Record: list path, list shape (DRF envelope assumed), and the add/update/remove verbs + body fields (commonly a card `id`/`uid` + `quantity`). **Default assumption for Step 3:** list `GET /collection/`, add `POST /collection/`, update `PATCH /collection/`, remove `POST /collection/delete/` with a body of card refs. If the real verbs differ, adjust the path/method strings; keep the `--file`-driven body contract unchanged.

- [ ] **Step 1: Write the failing client test** — `src/client/collection.test.ts`

```ts
import { describe, it, expect } from "vitest";
import { collection } from "./collection.js";

function http(payload: unknown) {
  const calls: any[] = [];
  return { http: { request: async (req: any) => (calls.push(req), payload) } as any, calls };
}

describe("collection", () => {
  it("list hits /collection/ with pageSize", async () => {
    const { http: h, calls } = http({ count: 0, next: null, results: [] });
    await collection.list(h, { pageSize: 50 });
    expect(calls[0]).toMatchObject({ method: "GET", path: "/collection/", query: { pageSize: 50 } });
  });
  it("add POSTs the body to /collection/", async () => {
    const { http: h, calls } = http({ ok: true });
    await collection.add(h, [{ card: 1, quantity: 2 }]);
    expect(calls[0]).toMatchObject({ method: "POST", path: "/collection/", body: [{ card: 1, quantity: 2 }] });
  });
  it("update PATCHes /collection/", async () => {
    const { http: h, calls } = http({ ok: true });
    await collection.update(h, [{ card: 1, quantity: 5 }]);
    expect(calls[0]).toMatchObject({ method: "PATCH", path: "/collection/", body: [{ card: 1, quantity: 5 }] });
  });
  it("remove POSTs to /collection/delete/", async () => {
    const { http: h, calls } = http(null);
    await collection.remove(h, [{ card: 1 }]);
    expect(calls[0]).toMatchObject({ method: "POST", path: "/collection/delete/", body: [{ card: 1 }] });
  });
});
```

- [ ] **Step 2: Run test, verify it fails** — FAIL.

- [ ] **Step 3: Write `src/schemas/collection.ts`**

```ts
import { z } from "zod";
import { paginated } from "./common.js";

export const collectionCard = z
  .object({
    id: z.number().optional(),
    quantity: z.number().optional(),
    card: z.object({}).passthrough().optional(),
  })
  .passthrough();

export const collectionListResponse = paginated(collectionCard);

/** Mutation body: an array of card refs. Loose — shape confirmed in Task 18 Step 0. */
export const collectionBody = z.array(z.object({}).passthrough());

export const collectionAddExample = [{ card: 123456, quantity: 1 }];
export const collectionRemoveExample = [{ card: 123456 }];
```

- [ ] **Step 4: Write `src/client/collection.ts`**

```ts
import type { HttpClient } from "./http.js";
import { collectionBody, collectionListResponse } from "../schemas/collection.js";
import { parse } from "./_parse.js";

export interface CollectionListArgs {
  page?: number;
  pageSize?: number;
}

export const collection = {
  async list(http: HttpClient, args: CollectionListArgs = {}) {
    const data = await http.request({
      method: "GET",
      path: "/collection/",
      query: { page: args.page, pageSize: args.pageSize },
    });
    return parse(collectionListResponse, data);
  },
  async add(http: HttpClient, body: unknown) {
    const parsed = collectionBody.parse(body);
    return http.request({ method: "POST", path: "/collection/", body: parsed });
  },
  async update(http: HttpClient, body: unknown) {
    const parsed = collectionBody.parse(body);
    return http.request({ method: "PATCH", path: "/collection/", body: parsed });
  },
  async remove(http: HttpClient, body: unknown) {
    const parsed = collectionBody.parse(body);
    await http.request({ method: "POST", path: "/collection/delete/", body: parsed });
    return { removed: parsed.length };
  },
};
```

- [ ] **Step 5: Run client test, verify pass** — PASS.

- [ ] **Step 6: Write `src/cli/collection.ts`**

```ts
import { Command } from "commander";
import { collection } from "../client/collection.js";
import { runWithHttp, type CliDeps } from "./_utils.js";
import { readBody, emitSchema, requireFile } from "./_body.js";
import { collectionAddExample, collectionRemoveExample } from "../schemas/collection.js";

export function registerCollection(program: Command, deps: CliDeps = {}): void {
  const cmd = program.command("collection").description("the user's card collection");

  cmd
    .command("list")
    .option("--page <n>", "page number", "1")
    .option("--page-size <n>", "items per page", "50")
    .action((opts) =>
      runWithHttp({ program, tag: "collection.list", deps, requireAuth: true }, (http) =>
        collection.list(http, { page: Number(opts.page), pageSize: Number(opts.pageSize) }),
      ),
    );

  cmd
    .command("add")
    .option("--file <path>", "JSON array of card refs, or `-` for stdin")
    .option("--schema", "print a minimal JSON body and exit")
    .action(async (opts) => {
      if (opts.schema) return emitSchema(collectionAddExample, deps);
      if (!requireFile(opts, deps)) return;
      const body = await readBody(opts.file);
      await runWithHttp({ program, tag: "collection.add", deps, requireAuth: true }, (http) =>
        collection.add(http, body),
      );
    });

  cmd
    .command("update")
    .option("--file <path>", "JSON array of card refs, or `-` for stdin")
    .option("--schema", "print a minimal JSON body and exit")
    .action(async (opts) => {
      if (opts.schema) return emitSchema(collectionAddExample, deps);
      if (!requireFile(opts, deps)) return;
      const body = await readBody(opts.file);
      await runWithHttp({ program, tag: "collection.update", deps, requireAuth: true }, (http) =>
        collection.update(http, body),
      );
    });

  cmd
    .command("remove")
    .option("--file <path>", "JSON array of card refs, or `-` for stdin")
    .option("--schema", "print a minimal JSON body and exit")
    .action(async (opts) => {
      if (opts.schema) return emitSchema(collectionRemoveExample, deps);
      if (!requireFile(opts, deps)) return;
      const body = await readBody(opts.file);
      await runWithHttp({ program, tag: "collection.remove", deps, requireAuth: true }, (http) =>
        collection.remove(http, body),
      );
    });
}
```

- [ ] **Step 7: Commit**

```bash
git add src/schemas/collection.ts src/client/collection.ts src/client/collection.test.ts src/cli/collection.ts
git commit -m "feat: collection read + write"
```

---

## Task 19: bin.ts wiring

**Files:**
- Create: `src/bin.ts`
- Test: `src/bin.test.ts`

- [ ] **Step 1: Write the failing test** — `src/bin.test.ts`

```ts
import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";

function run(args: string[]): { stdout: string; status: number } {
  try {
    const stdout = execFileSync("npx", ["tsx", "src/bin.ts", ...args], { encoding: "utf8" });
    return { stdout, status: 0 };
  } catch (e: any) {
    return { stdout: (e.stdout ?? "") + (e.stderr ?? ""), status: e.status ?? 1 };
  }
}

describe("bin", () => {
  it("prints help listing every resource", () => {
    const { stdout } = run(["--help"]);
    for (const c of ["auth", "decks", "cards", "collection", "folders", "user"]) {
      expect(stdout).toContain(c);
    }
  });

  it("decks create --schema prints a body without network and exits 0", () => {
    const { stdout, status } = run(["decks", "create", "--schema"]);
    expect(status).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({ name: expect.any(String) });
  });
});
```

- [ ] **Step 2: Run test, verify it fails** — FAIL (no `./bin.js`).

- [ ] **Step 3: Write `src/bin.ts`**

```ts
#!/usr/bin/env node
import { Command } from "commander";
import { writeError } from "./output.js";
import { exitCodeFor, ArchidektError } from "./errors.js";
import { registerAuth } from "./cli/auth.js";
import { registerDecks } from "./cli/decks.js";
import { registerCards } from "./cli/cards.js";
import { registerCollection } from "./cli/collection.js";
import { registerFolders } from "./cli/folders.js";
import { registerUser } from "./cli/user.js";

const program = new Command();
program
  .name("archidekt")
  .description("CLI for the Archidekt API — JSON-by-default, agent-friendly")
  .version("0.1.0")
  .option("--pretty", "human-readable table output instead of JSON")
  .option("--json", "JSON output (default; explicit for clarity)")
  .option("--token <token>", "override resolved auth token for this invocation")
  .option("--timeout <ms>", "request timeout in ms (default 30000)");

registerAuth(program);
registerDecks(program);
registerCards(program);
registerCollection(program);
registerFolders(program);
registerUser(program);

program.parseAsync(process.argv).catch((err) => {
  const mode = program.opts().pretty ? "pretty" : "json";
  writeError(err, { mode });
  process.exit(err instanceof ArchidektError ? exitCodeFor(err.code) : 1);
});
```

- [ ] **Step 4: Run test, verify pass** — `npx vitest run src/bin.test.ts` → PASS.

- [ ] **Step 5: Build check**

Run: `npm run build`
Expected: `tsc` exits 0, `dist/bin.js` exists. If type errors appear, fix them before committing.

- [ ] **Step 6: Full suite + lint**

Run: `npm test && npm run lint`
Expected: all tests pass, lint clean.

- [ ] **Step 7: Commit**

```bash
git add src/bin.ts src/bin.test.ts
git commit -m "feat: wire up bin entrypoint with all resources"
```

---

## Task 20: e2e @live smoke tests

**Files:**
- Create: `src/e2e.test.ts`

- [ ] **Step 1: Write the live tests** — `src/e2e.test.ts`

```ts
import { describe, it, expect } from "vitest";
import { createHttpClient } from "./client/http.js";
import { decks } from "./client/decks.js";
import { cards } from "./client/cards.js";

const LIVE = process.env.LIVE === "1";
const d = LIVE ? describe : describe.skip;

d("@live archidekt public API", () => {
  it("reads a public deck by id", async () => {
    const http = createHttpClient();
    const deck = await decks.get(http, "1");
    expect(deck.id).toBe(1);
  });

  it("searches decks", async () => {
    const http = createHttpClient();
    const r = await decks.search(http, { pageSize: 1 });
    expect(typeof r.count).toBe("number");
  });

  it("searches cards by name", async () => {
    const http = createHttpClient();
    const r = await cards.search(http, { name: "island", pageSize: 1 });
    expect(r.results.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run live tests** — Run: `LIVE=1 npx vitest run src/e2e.test.ts`
Expected: 3 passing tests hitting the real API. If schema parse fails, the API drifted — widen the relevant schema in `src/schemas/` and re-run.

- [ ] **Step 3: Confirm they skip without the flag** — Run: `npx vitest run src/e2e.test.ts` → all skipped.

- [ ] **Step 4: Commit**

```bash
git add src/e2e.test.ts
git commit -m "test: @live smoke tests for public endpoints"
```

---

## Task 21: SKILL.md (agent-facing contract)

**Files:**
- Create: `SKILL.md`

- [ ] **Step 1: Write `SKILL.md`** (model on `/home/forsmark/.claude/skills/hevy-cli/SKILL.md`)

```markdown
---
name: archidekt-cli
description: Use when the user asks to read, search, or modify Archidekt MTG data (decks, cards, the user's collection, deck folders, user profiles). Wraps the unofficial Archidekt API via the archidekt CLI.
---

# Archidekt CLI

The `archidekt` binary is on PATH. Use it directly. Reads need no auth; writes do.

## Precondition for authed commands — run first

\`\`\`bash
archidekt auth status
\`\`\`
- Exit `0` with `reachable: true` → token works.
- Exit `2` → tell the user to run `archidekt auth login` (do not run it — it prompts).

Read commands (deck get/search, card search/get, public `user info <name>`) work with no token.

## Output contract
- **stdout** = JSON data only. Default format.
- **stderr** = error JSON `{"error":{"code","message","status","details"}}` plus logs.
- Never use `--pretty` when parsing programmatically.

## Recipes
| Intent | Command |
|---|---|
| Get a deck | `archidekt decks get <id>` |
| Search decks | `archidekt decks search --owner <user> --format <n> --page-size 10` |
| Create a deck | `archidekt decks create --file body.json` (`--schema` for a template) |
| Update a deck | `archidekt decks update <id> --file body.json` |
| Delete a deck | `archidekt decks delete <id>` |
| Search cards | `archidekt cards search --name "lightning bolt" --page-size 10` |
| Get a card | `archidekt cards get <id>` |
| List collection | `archidekt collection list --page-size 50` |
| Add to collection | `archidekt collection add --file cards.json` (`--schema` for shape) |
| Remove from collection | `archidekt collection remove --file cards.json` |
| List folders | `archidekt folders list` |
| Create a folder | `archidekt folders create --file folder.json` |
| Current user | `archidekt user info` |
| Named user | `archidekt user info <username>` |
| Get a body template | `archidekt <resource> <create\|update\|add\|remove> --schema` (no API call) |

## Error branching
| Exit | Code | Action |
|---|---|---|
| 2 | AUTH_MISSING / AUTH_INVALID | Ask the user to run `archidekt auth login` |
| 3 | VALIDATION | Body/flags malformed — show `error.details`, re-ask |
| 4 | NOT_FOUND | The id doesn't exist or the deck is private |
| 5 | NETWORK | Transient — retry once |
| 6 | SCHEMA | Unofficial API drifted (or wrong path) — surface details verbatim |
| 1 | HTTP | Show `error.message` and `error.status` |
```

- [ ] **Step 2: Verify the binary matches every recipe** — Run: `npm run build` then spot-check `node dist/bin.js --help`, `node dist/bin.js decks create --schema`. Fix any mismatch between SKILL.md and actual commands.

- [ ] **Step 3: Commit**

```bash
git add SKILL.md
git commit -m "docs: agent-facing SKILL.md contract"
```

---

## Final verification

- [ ] Run `npm test` — all unit/integration tests pass.
- [ ] Run `npm run build` — clean `tsc` build.
- [ ] Run `npm run lint` — clean.
- [ ] Run `LIVE=1 npm run test:live` — public smoke tests pass against the real API.
- [ ] Manually confirm the contract: `node dist/bin.js cards search --name island | head` emits pure JSON on stdout; a bad id emits error JSON on stderr with exit 4.
- [ ] Update `/home/forsmark/Development/CLI_ARCHITECTURE.md` §7 per-tool table with an `archidekt-cli` row (REST, keychain → `ARCHIDEKT_TOKEN`, login via username/password; notes the loose schemas for the open-beta API). Commit.

---

## Notes for the implementer

- **Probe-then-pin tasks (9, 12.0, 14.0, 15.0, 17.0, 18.0):** the unofficial API's exact paths/verbs/body fields are confirmed live before the client method is finalized. Each task states the default assumption and the single string(s) to change if the probe disagrees. Never fake a passing test against an unverified path — the `@live` tests and manual probes are the ground truth.
- **Schemas stay loose** (`.passthrough()`, optional). The contract's `SCHEMA` error (exit 6) is the safety net when the API drifts; better to surface drift than to over-constrain reads.
- **`requireAuth`** is the single switch separating public reads from authed writes. Reads pass `false`; everything touching collection/folders/deck-writes/current-user passes `true`.
```
