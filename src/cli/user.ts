import { Command } from "commander";
import { userClient } from "../client/user.js";
import { runWithHttp, type CliDeps } from "./_utils.js";

export function registerUser(program: Command, deps: CliDeps = {}): void {
  const cmd = program.command("user").description("Archidekt user profiles");

  cmd
    .command("info [username]")
    .description("named user, or the logged-in user when omitted")
    .action((username) =>
      runWithHttp(
        { program, tag: "user.info", deps, requireAuth: !username },
        (http) => (username ? userClient.byName(http, username) : userClient.info(http)),
      ),
    );
}
