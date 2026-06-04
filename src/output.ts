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
