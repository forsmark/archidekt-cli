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
