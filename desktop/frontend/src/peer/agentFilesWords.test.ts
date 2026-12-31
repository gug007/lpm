import { describe, expect, it } from "vitest";
import { askerLabel, missedRequestWords, type MissedAgentRequest } from "./agentFilesWords";

describe("agentFilesWords", () => {
  it("names the asker by what lpm could tell", () => {
    expect(askerLabel({ agent: "Codex", project: "shop" })).toBe("Codex in shop");
    expect(askerLabel({ agent: "", project: "shop" })).toBe("a command in shop");
    expect(askerLabel({ agent: "", project: "" })).toBe("a program outside lpm's terminals");
    expect(askerLabel({ agent: "", project: "shop", kind: "run" })).toBe("a program in shop");
  });
});

describe("missedRequestWords", () => {
  const asked = { id: "r1", machine: "Studio", agent: "Claude", project: "saas-app", pane: "pty-1", tabGrant: true, minutes: 5 };
  const run = (command: string, over = {}): MissedAgentRequest => ({ ...asked, kind: "run", command, cwd: "", ...over });

  it("says who asked, for what and where", () => {
    expect(missedRequestWords(run("pnpm test"), "SaaS App")).toEqual({
      title: "No one answered Claude in SaaS App",
      description: "It stopped waiting to run “pnpm test” on Studio after 5 minutes.",
    });
    expect(missedRequestWords(run("ls", { agent: "", project: "", minutes: 1 }), "")).toEqual({
      title: "No one answered a program outside lpm's terminals",
      description: "It stopped waiting to run “ls” on Studio after 1 minute.",
    });
  });

  it("keeps a long command to one short line", () => {
    const { description } = missedRequestWords(run(`cd app &&\n  ${"x".repeat(300)}`), "app");
    expect(description).toMatch(/^It stopped waiting to run “cd app && x+…” on Studio/);
    expect(description.length).toBeLessThan(190);
  });

  it("says which way files were to go", () => {
    const copy = { ...asked, kind: "copy", from: "a", to: "b", bytes: 1, sensitive: [], replaces: false } as const;
    const words = (files: number, pulling: boolean) =>
      missedRequestWords({ ...copy, sensitive: [], files, pulling }, "app").description;
    expect(words(12, false)).toBe("It stopped waiting to copy 12 files to Studio after 5 minutes.");
    expect(words(1, true)).toBe("It stopped waiting to copy 1 file from Studio after 5 minutes.");
  });
});
