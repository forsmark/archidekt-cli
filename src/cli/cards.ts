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
