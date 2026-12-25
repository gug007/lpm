import { describe, expect, it, vi } from "vitest";
import { beginSaving, endSaving, holdForSaving, landedPath, noteSavingChips, savingKind, withoutSaving } from "./composerSavingImages";

const settle = () => new Promise((done) => setTimeout(done));
const image = () => "image" as const;

describe("pictures still being saved", () => {
  it("hold a send until every one is in the prompt", async () => {
    beginSaving("a", [1, 2], image);
    const settled = vi.fn();
    expect(holdForSaving("a", settled)).toBe(true);
    endSaving("a", 1, "/tmp/1.png", () => {});
    await settle();
    expect(settled).not.toHaveBeenCalled();
    const place = vi.fn();
    expect(endSaving("a", 2, "/tmp/2.png", place)).toBe(true);
    expect(place).toHaveBeenCalledOnce();
    await settle();
    expect(settled).toHaveBeenCalledWith(true);
    expect(holdForSaving("a", settled)).toBe(false);
    expect(landedPath("a", 2)).toBe("/tmp/2.png");
  });

  it("call a held send off when one fails", async () => {
    beginSaving("b", [1], image);
    const settled = vi.fn();
    holdForSaving("b", settled);
    endSaving("b", 1, null, () => {});
    await settle();
    expect(settled).toHaveBeenCalledWith(false);
  });

  it("stop holding once their chip is deleted, and hold again if it comes back", () => {
    beginSaving("c", [1], image);
    noteSavingChips("c", new Set());
    expect(holdForSaving("c", () => {})).toBe(false);
    expect(savingKind("c", 1)).toBe("image");
    noteSavingChips("c", new Set([1]));
    expect(holdForSaving("c", () => {})).toBe(true);
    noteSavingChips("c", new Set());
    expect(endSaving("c", 1, null, () => {})).toBe(false);
  });

  it("are left out of the copy kept on disk", () => {
    beginSaving("d", [3], image);
    expect(withoutSaving("d", "look at [Image #3] and [Image #1]", new Map())).toBe("look at and [Image #1]");
  });

  it("don't take a saved picture under the same number out of that copy", () => {
    beginSaving("e", [1], image);
    expect(withoutSaving("e", "[Image #1] older", new Map([[1, "/tmp/older.png"]]))).toBe("[Image #1] older");
  });
});
