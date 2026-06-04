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
