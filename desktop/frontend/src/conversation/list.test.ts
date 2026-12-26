import { describe, expect, it } from "vitest";
import { applyFrame, EMPTY_LIST, prependPage } from "./list";
import type { ConversationItem } from "./types";

const text = (id: string, body = id): ConversationItem => ({ id, kind: "text", text: body });
const ids = (items: ConversationItem[]) => items.map((item) => item.id);

describe("applyFrame", () => {
  it("replaces the list on a reset and keeps whether there's more", () => {
    const list = applyFrame(EMPTY_LIST, { ok: true, reset: true, items: [text("a")], more: true });
    expect(ids(list.items)).toEqual(["a"]);
    expect(list).toMatchObject({ more: true, loaded: true });
  });

  it("keeps what was scrolled back to when a reset goes on from it", () => {
    const list = { items: [text("x"), text("a"), text("b")], more: true, loaded: true };
    const next = applyFrame(list, { ok: true, reset: true, items: [text("a"), text("c")], more: false });
    expect(ids(next.items)).toEqual(["x", "a", "c"]);
    expect(next.more).toBe(true);
  });

  it("updates changed entries and appends new ones", () => {
    const list = { items: [text("a"), text("b", "running")], more: false, loaded: true };
    const next = applyFrame(list, { ok: true, reset: false, items: [text("b", "done"), text("c")] });
    expect(next.items).toEqual([text("a"), text("b", "done"), text("c")]);
  });

  it("keeps the list and says why on an error", () => {
    const list = { items: [text("a")], more: false, loaded: true };
    expect(applyFrame(list, { ok: false, error: "gone" })).toMatchObject({ error: "gone", items: [text("a")] });
    expect(applyFrame(list, { ok: false }).error).toBe("Couldn't read the conversation.");
  });
});

describe("applyFrame's context meter", () => {
  it("takes the meter from any frame, one with no entries too, and keeps it through one without", () => {
    const usage = { used: 60_000, window: 200_000, left: 70 };
    const list = applyFrame(EMPTY_LIST, { ok: true, reset: true, items: [text("a")], usage });
    expect(list.usage).toEqual(usage);
    const later = applyFrame(list, { ok: true, reset: false, items: [], usage: { ...usage, left: 64 } });
    expect(later).toMatchObject({ items: [text("a")], usage: { left: 64 } });
    expect(applyFrame(later, { ok: true, reset: false, items: [text("b")] }).usage).toEqual({ ...usage, left: 64 });
    expect(applyFrame(later, { ok: true, reset: false, items: [] })).toBe(later);
  });
});

describe("applyFrame's pins", () => {
  const pins = [{ id: "a", label: "First" }];

  it("takes them as they change, and forgets them with the conversation they were in", () => {
    const list = applyFrame(EMPTY_LIST, { ok: true, reset: true, items: [text("a")], pins: [] });
    expect(list.pins).toEqual([]);
    const pinned = applyFrame(list, { ok: true, reset: false, items: [], pins });
    expect(pinned.pins).toEqual(pins);
    expect(applyFrame(pinned, { ok: true, reset: false, items: [text("b")] }).pins).toBe(pins);
    expect(applyFrame(pinned, { ok: true, reset: true, items: [text("z")] }).pins).toBeUndefined();
  });
});

describe("applyFrame's videos", () => {
  const videos = [{ id: "v", item: "a", depth: "idea", stage: "making", step: 0, startedAt: 1 } as const];

  it("takes them as they change, and why there are none", () => {
    const list = applyFrame(EMPTY_LIST, { ok: true, reset: true, items: [text("a")], videos: [] });
    const made = applyFrame(list, { ok: true, reset: false, items: [], videos: [...videos] });
    expect(made.videos).toEqual(videos);
    expect(applyFrame(made, { ok: true, reset: false, items: [text("b")] }).videos).toBe(made.videos);
    expect(applyFrame(made, { ok: true, reset: false, items: [] })).toBe(made);
    const off = applyFrame(made, { ok: true, reset: true, items: [text("z")], videosOff: "Videos record on a Mac" });
    expect(off).toMatchObject({ videos: undefined, videosOff: "Videos record on a Mac" });
  });

  it("keep the ones a frame says nothing new about, so only the one moving on is drawn again", () => {
    const [video] = videos;
    const list = applyFrame(EMPTY_LIST, { ok: true, reset: true, items: [], videos: [video, { ...video, id: "w", item: "b" }] });
    const next = applyFrame(list, { ok: true, reset: false, items: [], videos: [{ ...video }, { ...video, id: "w", item: "b", step: 1 }] });
    expect(next.videos![0]).toBe(list.videos![0]);
    expect(next.videos![1]).toMatchObject({ id: "w", step: 1 });
  });
});

describe("prependPage", () => {
  it("puts earlier entries in front while the list still starts there", () => {
    const list = { items: [text("b")], more: true, loaded: true };
    const page = { ok: true, items: [text("a")], more: false };
    expect(prependPage(list, "b", page)).toMatchObject({ more: false });
    expect(ids(prependPage(list, "b", page).items)).toEqual(["a", "b"]);
    expect(prependPage(list, "z", page)).toBe(list);
  });

  it("takes only what's missing when a shorter page went in first", () => {
    const list = { items: [text("b"), text("c")], more: true, loaded: true };
    const page = { ok: true, items: [text("a"), text("b")], more: false };
    expect(prependPage(list, "c", page)).toMatchObject({ items: [text("a"), text("b"), text("c")], more: false });
  });
});
