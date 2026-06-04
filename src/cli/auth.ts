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
