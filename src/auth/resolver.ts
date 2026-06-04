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
