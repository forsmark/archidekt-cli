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
