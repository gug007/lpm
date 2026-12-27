// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { clearPrDraft, prDraft, savePrDraft } from "./prDrafts";

const text = { title: "Resume the job", description: "It stopped halfway." };

describe("pull request drafts", () => {
  beforeEach(() => window.localStorage.clear());

  it("keeps one per project and branch", () => {
    savePrDraft("/a", "feat/x", text, 1000);
    savePrDraft("/a", "feat/y", { title: "Other", description: "" }, 2000);
    expect(prDraft("/a", "feat/x", 3000)).toEqual({ ...text, savedAt: 1000 });
    expect(prDraft("/a", "feat/y", 3000)?.title).toBe("Other");
    expect(prDraft("/b", "feat/x", 3000)).toBeNull();
  });

  it("keeps a description without a title, and forgets it when both are empty", () => {
    savePrDraft("/a", "x", { title: "", description: "Why" }, 1000);
    expect(prDraft("/a", "x", 2000)?.description).toBe("Why");
    savePrDraft("/a", "x", { title: " ", description: "" }, 2000);
    expect(prDraft("/a", "x", 3000)).toBeNull();
    savePrDraft("/a", "x", text, 1000);
    clearPrDraft("/a", "x");
    expect(prDraft("/a", "x", 2000)).toBeNull();
  });

  it("drops drafts older than two weeks and unreadable storage", () => {
    savePrDraft("/a", "x", text, 0);
    expect(prDraft("/a", "x", 15 * 24 * 60 * 60 * 1000)).toBeNull();
    window.localStorage.setItem("lpm:pr-drafts:v1", "{not json");
    expect(prDraft("/a", "x")).toBeNull();
  });
});
