import { describe, expect, it, vi } from "vitest";
import { createInputTab, loadComposerDraft, saveComposerDraft, type ComposerInputTab } from "./composerDrafts";
import { deliverSavedImage, restoreTab, subscribeTabEvents, withTabBack } from "./composerTabEvents";

const tab = (text: string): ComposerInputTab => ({ ...createInputTab(), text });

describe("a closed prompt put back", () => {
  it("goes in its place, or replaces a lone blank one", () => {
    const [a, b, c] = [tab("a"), tab("b"), tab("c")];
    expect(withTabBack([a, c], b, 1)).toEqual([a, b, c]);
    expect(withTabBack([tab("")], b, 1)).toEqual([b]);
  });

  it("reaches the parked draft once its composer is gone, and the live one before", () => {
    const [a, b] = [tab("a"), tab("b")];
    saveComposerDraft("t1", { tabs: [a], activeTabId: a.id, history: [] });
    restoreTab("t1", "t1", b, 0);
    const parked = loadComposerDraft("t1")!;
    expect(parked.tabs.map((t) => t.text)).toEqual(["b", "a"]);
    expect(parked.activeTabId).toBe(b.id);

    const restored = vi.fn();
    const off = subscribeTabEvents("t1", { restored, imageSaved: vi.fn() });
    restoreTab("t1", "t1", b, 0);
    expect(restored).toHaveBeenCalledWith(b, 0);
    off();
  });
});

describe("a picture saved after its composer was swapped out", () => {
  it("lands in the parked prompt, or takes its chip out when it failed", () => {
    const a = tab("see [Image #1] and [Image #2]");
    saveComposerDraft("t2", { tabs: [a], activeTabId: a.id, history: [] });
    deliverSavedImage("t2", "t2", a.id, 1, "/tmp/1.png");
    deliverSavedImage("t2", "t2", a.id, 2, null);
    const parked = loadComposerDraft("t2")!.tabs[0];
    expect(parked.text).toBe("see [Image #1] and");
    expect(parked.imagePaths.get(1)).toBe("/tmp/1.png");
  });

  it("leaves alone another picture under the same number", () => {
    const a = tab("see [Image #1]");
    a.imagePaths.set(1, "/tmp/other.png");
    saveComposerDraft("t3", { tabs: [a], activeTabId: a.id, history: [] });
    for (const path of ["/tmp/1.png", null]) {
      deliverSavedImage("t3", "t3", a.id, 1, path);
      const parked = loadComposerDraft("t3")!.tabs[0];
      expect(parked.text).toBe("see [Image #1]");
      expect(parked.imagePaths.get(1)).toBe("/tmp/other.png");
    }
  });
});
