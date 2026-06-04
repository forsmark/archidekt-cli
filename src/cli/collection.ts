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
