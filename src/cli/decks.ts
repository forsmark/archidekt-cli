import { Command } from "commander";
import { decks } from "../client/decks.js";
import { runWithHttp, type CliDeps } from "./_utils.js";
import { readBody, emitSchema, requireFile, requirePositional } from "./_body.js";
import { deckBodyExample } from "../schemas/deck.js";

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
}
