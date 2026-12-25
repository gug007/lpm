import { describe, expect, it } from "vitest";
import { commandLog, commandLogTail, isCommandOutput } from "./jobCommandLog";
import type { JobHistoryEntry } from "./jobsFormat";

describe("commandLog", () => {
  it("keeps the spaces and line breaks a table is made of", () => {
    const table = "database      rows\naccounts   1204332\n\n  total          3";
    expect(commandLog(`\n  \n${table}\n\n`)).toBe(table);
  });

  it("drops colours and shows a progress line as it ended", () => {
    expect(commandLog("\u001b[32m✓\u001b[0m built\r\n10%\r55%\r100%\r\ndone\u0007")).toBe("✓ built\n100%\ndone");
  });

  it("cuts a long one to its last lines while it runs", () => {
    expect(commandLogTail("1\n2\n3\n4", 2)).toBe("3\n4");
  });
});

describe("isCommandOutput", () => {
  const entry = (fields: Partial<JobHistoryEntry>): JobHistoryEntry => ({
    at: 1,
    result: "completed",
    output: "ok",
    ...fields,
  });

  it("is what a command printed, not an agent's message or lpm's own words", () => {
    const command = { runKind: "cmd" } as const;
    expect(isCommandOutput(command, entry({}))).toBe(true);
    expect(isCommandOutput(command, entry({ result: "error", output: "FAIL", durationSecs: 3 }))).toBe(true);
    expect(isCommandOutput({ runKind: "prompt" }, entry({}))).toBe(false);
    expect(isCommandOutput(command, entry({ session: "a1" }))).toBe(false);
    expect(isCommandOutput(command, entry({ result: "skipped-pending-copy" }))).toBe(false);
    expect(isCommandOutput(command, entry({ result: "error", output: "Couldn't duplicate the project" }))).toBe(false);
  });
});
