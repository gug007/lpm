import { describe, expect, it } from "vitest";
import { jobMemoryIn } from "./jobMemory";
import { prefixName } from "./peer/markers";

const standaloneThere = prefixName("abcdef12", "");

const memory = { session: "job-fix-ci", saved: [{ project: "web", at: 5 }, { project: "", at: 7 }, { project: standaloneThere, at: 9 }] };

describe("what an automation remembers", () => {
  it("is the picked project's own", () => {
    expect(jobMemoryIn({ memory }, "web")).toEqual({ session: "job-fix-ci", savedAt: 5, holder: "web" });
    expect(jobMemoryIn({ memory }, "docs")).toEqual({ session: "job-fix-ci", savedAt: null, holder: null });
    expect(jobMemoryIn({}, "web")).toBeNull();
  });

  it("opens in the Terminals page when it runs in no project here", () => {
    expect(jobMemoryIn({ memory }, "")?.holder).toBe("__global__");
    expect(jobMemoryIn({ memory }, standaloneThere)).toMatchObject({ savedAt: 9, holder: null });
  });
});
