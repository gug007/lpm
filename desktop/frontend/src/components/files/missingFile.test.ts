import { expect, it } from "vitest";
import { isMissingFile } from "./missingFile";

it("knows a file that is gone by the system's code, on every platform and host", () => {
  for (const error of [
    "cannot read src/a.ts: No such file or directory (os error 2)",
    "cannot read src/a.ts: The system cannot find the file specified. (os error 2)",
    "cannot read src/a.ts: Le chemin d’accès spécifié est introuvable. (os error 3)",
    "cannot read src/a.ts: Not a directory (os error 20)",
    "head: ./src/a.ts: No such file or directory",
    "/usr/bin/head: cannot open './src/a.ts' for reading: No such file or directory",
  ]) {
    expect(isMissingFile(error), error).toBe(true);
  }
});

it("leaves every other failure as it is", () => {
  for (const error of [
    "cannot read src/a.ts: Permission denied (os error 13)",
    "cannot read src/a.ts: Too many open files (os error 24)",
    "bash: line 1: cd: /srv/app: No such file or directory",
    "ssh: connect to host staging port 22: Connection refused",
    "peer not connected",
  ]) {
    expect(isMissingFile(error), error).toBe(false);
  }
});
