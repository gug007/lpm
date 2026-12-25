import { describe, expect, it } from "vitest";
import { copyAbouts, copyLabels, labelsToSave, newCopyDraft, type CopyDraft } from "./copyDrafts";
import type { CopyOverride } from "./types";

const copy = (id: string, patch: Partial<CopyDraft> = {}): CopyDraft => ({
  ...newCopyDraft("shop"),
  folderId: id,
  ...patch,
});
const on = (model: string, effort = "") => ({ model: { model, effort } });
const own: CopyOverride = { mode: "action", actionName: "claude", command: "", prompt: null };
const base = "shop";
const cli = "claude" as const;
const issue = { number: 431, title: "Retry failed webhooks", url: "https://github.com/acme/shop/issues/431" };

describe("newCopyDraft", () => {
  it("gives each copy its own six-character id", () => {
    const [a, b] = [newCopyDraft("shop"), newCopyDraft("shop")];
    expect(a.folderId).toMatch(/^[A-Za-z0-9]{6}$/);
    expect(a.folderId).not.toBe(b.folderId);
  });
});

describe("copyLabels", () => {
  it("names an untouched copy after the project and its id", () => {
    expect(copyLabels([copy("W0h1Jy")], { base })).toEqual(["shop-W0h1Jy"]);
  });

  it("names a copy after the model picked for it", () => {
    expect(copyLabels([copy("a", on("opus")), copy("b", on("sonnet"))], { base, cli })).toEqual([
      "shop-opus",
      "shop-sonnet",
    ]);
  });

  it("adds the level, then a number, where two copies run the same model", () => {
    expect(copyLabels([copy("a", on("opus", "high")), copy("b", on("opus", "max"))], { base, cli })).toEqual([
      "shop-opus-high",
      "shop-opus-max",
    ]);
    expect(copyLabels([copy("a", on("opus")), copy("b", on("opus"))], { base, cli })).toEqual([
      "shop-opus",
      "shop-opus-2",
    ]);
  });

  it("leaves the level out while the model tells the copies apart, and uses it alone without one", () => {
    expect(copyLabels([copy("a", on("opus", "high")), copy("b", on("", "max"))], { base, cli })).toEqual([
      "shop-opus",
      "shop-max",
    ]);
  });

  it("steps past a name that's typed or already another project's", () => {
    const copies = [copy("a", { typedLabel: "shop-opus" }), copy("b", on("opus"))];
    expect(copyLabels(copies, { base, cli, taken: ["shop-opus-2"] })).toEqual(["shop-opus", "shop-opus-3"]);
  });

  it("never changes a typed label, an emptied one included", () => {
    const copies = [copy("a", { ...on("opus"), typedLabel: "login fix" }), copy("b", { ...on("opus"), typedLabel: "" })];
    expect(copyLabels(copies, { base, cli })).toEqual(["login fix", ""]);
  });

  it("ignores the model of a copy that runs something else, or when no agent takes one", () => {
    expect(copyLabels([copy("a", { ...on("opus"), override: own })], { base, cli })).toEqual(["shop-a"]);
    expect(copyLabels([copy("a", on("opus"))], { base, cli: null })).toEqual(["shop-a"]);
  });

  it("names copies after the issue they start from, numbered from the second on", () => {
    expect(copyLabels([copy("a"), copy("b"), copy("c", { typedLabel: "mine" })], { base, issue })).toEqual([
      "#431 Retry failed webhooks",
      "#431 Retry failed webhooks 2",
      "mine",
    ]);
  });
});

describe("labelsToSave", () => {
  it("leaves the project's name and id unset, and saves every other label", () => {
    const copies = [copy("a"), copy("b", on("opus")), copy("c", { typedLabel: " login fix " }), copy("d", { typedLabel: "shop-d" })];
    expect(labelsToSave(copies, { base, cli })).toEqual(["", "shop-opus", "login fix", ""]);
  });
});

describe("copyAbouts", () => {
  it("links the issue until something is typed", () => {
    expect(copyAbouts([copy("a"), copy("b", { typedAbout: "" })], issue)).toEqual([issue.url, ""]);
    expect(copyAbouts([copy("a")], null)).toEqual([""]);
  });
});
