import { describe, expect, it } from "vitest";
import {
  INSTRUCTION_PARTS,
  asRepoRules,
  globalTextToSave,
  insertDefault,
  instructionsInEffect,
  partInEffect,
  type RepoRules,
} from "./instructionSources";
import { DEFAULT_COMMIT_INSTRUCTIONS } from "./aiInstructions";

const [commit] = INSTRUCTION_PARTS.commit;

const rules = (useGlobal: boolean, files: string[] = []): RepoRules => ({
  useGlobal,
  files: { commit: files, "pr-title": files, "pr-description": files, "branch-name": files },
});

describe("partInEffect", () => {
  it("prefers the project's own text over everything else", () => {
    expect(partInEffect(commit, "  Use emoji\n", "Be terse", rules(false, ["AGENTS.md"]))).toEqual({
      label: "Commit message",
      text: "Use emoji",
      source: "project",
    });
  });

  it("falls back to the global text when the project's is blank", () => {
    expect(partInEffect(commit, " \n ", "Be terse", rules(true, ["AGENTS.md"])).source).toBe("global");
  });

  it("skips the global text in a project that turned it off", () => {
    expect(partInEffect(commit, "", "Be terse", rules(false, ["AGENTS.md", "CONTRIBUTING.md"]))).toEqual({
      label: "Commit message",
      text: "Follows AGENTS.md and CONTRIBUTING.md, then lpm's default.",
      source: "repo",
    });
    expect(partInEffect(commit, "", "Be terse", rules(false)).source).toBe("default");
  });

  it("follows the repo's rules when no text is set", () => {
    expect(partInEffect(commit, "", "", rules(true, ["AGENTS.md"])).source).toBe("repo");
  });

  it("counts a global text that is still the default as none", () => {
    const saved = `${DEFAULT_COMMIT_INSTRUCTIONS}\n`;
    expect(partInEffect(commit, "", saved, rules(true, ["AGENTS.md"])).source).toBe("repo");
    expect(partInEffect(commit, "", saved, rules(true))).toEqual({
      label: "Commit message",
      text: DEFAULT_COMMIT_INSTRUCTIONS,
      source: "default",
    });
  });

  it("goes by the texts alone on a computer whose lpm doesn't read repo rules", () => {
    expect(partInEffect(commit, "", "Be terse", null).source).toBe("global");
    expect(partInEffect(commit, "", "", null).source).toBe("default");
  });
});

describe("instructionsInEffect", () => {
  const blank = { own: "", global: "" };

  it("names the strongest source of any part", () => {
    const source = (title: typeof blank, description: typeof blank) =>
      instructionsInEffect("pr", [title, description], rules(true, ["AGENTS.md"])).source;
    expect(source({ own: "Short", global: "" }, { own: "", global: "Long" })).toBe("project");
    expect(source(blank, { own: "", global: "Long" })).toBe("global");
    expect(source(blank, blank)).toBe("repo");
    expect(instructionsInEffect("pr", [blank, blank], rules(true)).source).toBe("default");
  });

  it("says whether there is a global text to turn off, and whether it can be", () => {
    const set = { own: "", global: "Be terse" };
    expect(instructionsInEffect("commit", [set], rules(false))).toMatchObject({ globalSet: true, useGlobal: false });
    expect(instructionsInEffect("commit", [blank], rules(true))).toMatchObject({ globalSet: false, useGlobal: true });
    expect(instructionsInEffect("commit", [set], null).useGlobal).toBeNull();
  });
});

describe("asRepoRules", () => {
  it("reads the rules, and nothing from an answer that isn't them", () => {
    expect(asRepoRules({ useGlobal: false, files: { commit: ["AGENTS.md"] } })).toEqual({
      useGlobal: false,
      files: { commit: ["AGENTS.md"] },
    });
    expect(asRepoRules({ useGlobal: true })).toEqual({ useGlobal: true, files: {} });
    expect(asRepoRules("")).toBeNull();
    expect(asRepoRules(null)).toBeNull();
  });
});

describe("insertDefault", () => {
  it("fills an empty editor with the default", () => {
    expect(insertDefault("  ", "Rules")).toBe("Rules");
  });

  it("adds the default after what is already there", () => {
    expect(insertDefault("Mine\n\n", "Rules")).toBe("Mine\nRules");
  });
});

describe("globalTextToSave", () => {
  it("stores nothing for the untouched default", () => {
    expect(globalTextToSave(`${DEFAULT_COMMIT_INSTRUCTIONS}\n`, DEFAULT_COMMIT_INSTRUCTIONS)).toBe("");
  });

  it("stores an edited text as written", () => {
    expect(globalTextToSave("Mine", DEFAULT_COMMIT_INSTRUCTIONS)).toBe("Mine");
  });
});
