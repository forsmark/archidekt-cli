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
