import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn((_id: string, _text: string, _todo?: string) => Promise.resolve()));
vi.mock("../../bridge/commands", () => ({ RemoteSetComposerDraft: push }));

class MemoryStorage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(i: number): string | null {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, String(v));
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
  clear(): void {
    this.map.clear();
  }
}

let store: MemoryStorage;

// Drafts and the inbound-prompt subscriptions live in module scope, so each test
// gets a fresh copy of the module.
beforeEach(() => {
  push.mockClear();
  vi.useFakeTimers();
  store = new MemoryStorage();
  vi.stubGlobal("localStorage", store);
  vi.resetModules();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("deliverPromptDraft", () => {
  it("hands the prompt to a mounted composer instead of parking it", async () => {
    const m = await import("./composerDrafts");
    const seen: Array<[string, Record<string, string>]> = [];
    m.subscribeInboundPrompt("term-1", (text, images) => seen.push([text, images]));

    m.deliverPromptDraft("term-1", "hk-1", "ship it", { "2": "/tmp/a.png" });

    expect(seen).toEqual([["ship it", { "2": "/tmp/a.png" }]]);
    expect(m.loadComposerDraft("term-1")).toBeUndefined();
  });

  it("parks the prompt as its own input when no composer is mounted", async () => {
    const m = await import("./composerDrafts");
    m.deliverPromptDraft("term-1", "hk-1", "ship it", { "2": "/tmp/a.png" });

    const draft = m.loadComposerDraft("term-1");
    expect(draft?.tabs).toHaveLength(1);
    expect(draft?.tabs[0].text).toBe("ship it");
    expect(draft?.tabs[0].imagePaths).toEqual(new Map([[2, "/tmp/a.png"]]));
    // The next paste there must not hand out a token this prompt already holds.
    expect(draft?.tabs[0].imgCounter).toBe(2);
    expect(draft?.activeTabId).toBe(draft?.tabs[0].id);
  });

  it("keeps a prompt already prepared there and lands beside it", async () => {
    const m = await import("./composerDrafts");
    const mine = m.createInputTab();
    mine.text = "mine";
    m.saveComposerDraft("term-1", { tabs: [mine], activeTabId: mine.id, history: [] }, "hk-1");

    m.deliverPromptDraft("term-1", "hk-1", "yours", {});

    const draft = m.loadComposerDraft("term-1");
    expect(draft?.tabs.map((t) => t.text)).toEqual(["mine", "yours"]);
    expect(draft?.activeTabId).toBe(draft?.tabs[1].id);
  });

  it("takes the place of a lone empty input rather than leaving it behind", async () => {
    const m = await import("./composerDrafts");
    const blank = m.createInputTab();
    m.saveComposerDraft("term-1", { tabs: [blank], activeTabId: blank.id, history: [] }, "hk-1");

    m.deliverPromptDraft("term-1", "hk-1", "yours", {});

    expect(m.loadComposerDraft("term-1")?.tabs.map((t) => t.text)).toEqual(["yours"]);
  });

  it("lands on the draft restored from disk instead of shadowing it", async () => {
    const persist = await import("./composerDraftPersist");
    const m = await import("./composerDrafts");
    const saved = m.createInputTab();
    saved.text = "typed before the restart";
    persist.schedulePersistDraft("hk-1", { tabs: [saved], activeTabId: saved.id, history: [] });
    vi.advanceTimersByTime(500);

    m.deliverPromptDraft("term-1", "hk-1", "moved in", {});

    expect(m.loadComposerDraft("term-1", "hk-1")?.tabs.map((t) => t.text)).toEqual([
      "typed before the restart",
      "moved in",
    ]);
  });

  it("persists the move so it survives a quit before that composer is opened", async () => {
    const persist = await import("./composerDraftPersist");
    const m = await import("./composerDrafts");
    m.deliverPromptDraft("term-1", "hk-1", "moved in", {});
    vi.advanceTimersByTime(500);

    expect(persist.loadPersistedDraft("hk-1")?.tabs.map((t) => t.text)).toEqual(["moved in"]);
  });

  it("hands a to-do's prompt over with the to-do it stands for", async () => {
    const m = await import("./composerDrafts");
    const seen: Array<string | undefined> = [];
    m.subscribeInboundPrompt("term-1", (_text, _images, ties) => seen.push(ties?.todoId));
    m.deliverPromptDraft("term-1", "hk-1", "Fix the cart", {}, { todoId: "todo-1" });
    m.deliverPromptDraft("term-1", "hk-1", "just words", {});

    expect(seen).toEqual(["todo-1", undefined]);
  });

  it("shows a phone a parked prompt, unless a composer or another computer does", async () => {
    const m = await import("./composerDrafts");
    m.deliverPromptDraft("term-1", "hk-1", "moved in", {});
    m.deliverPromptDraft("term-1", "hk-1", "Fix the cart", {}, { todoId: "todo-1" });
    expect(push.mock.calls).toEqual([
      ["term-1", "moved in", undefined],
      ["term-1", "Fix the cart", "todo-1"],
    ]);

    m.subscribeInboundPrompt("term-2", () => undefined);
    m.deliverPromptDraft("term-2", "hk-2", "moved in", {});
    m.deliverPromptDraft("peer-0a1b2c3d-pty-3", "hk-3", "moved in", {});
    expect(push).toHaveBeenCalledTimes(2);
  });

  it("keeps the to-do on a parked prompt through a restart", async () => {
    const persist = await import("./composerDraftPersist");
    const m = await import("./composerDrafts");
    m.deliverPromptDraft("term-1", "hk-1", "Fix the cart", {}, { todoId: "todo-1" });
    vi.advanceTimersByTime(500);

    expect(m.loadComposerDraft("term-1")?.tabs[0].todoId).toBe("todo-1");
    expect(persist.loadPersistedDraft("hk-1")?.tabs[0].todoId).toBe("todo-1");

    // The tab comes back under a new id, its prompt only on disk.
    expect(m.composerHoldsTodo("term-9", "hk-1", "todo-1")).toBe(true);
    expect(m.composerHoldsTodo("term-9", "hk-1", "todo-2")).toBe(false);
    expect(m.composerHoldsTodo("hk-1", "hk-1", "todo-1")).toBe(false);
  });

  it("lets the to-do go when a phone empties the prompt with no composer mounted", async () => {
    const m = await import("./composerDrafts");
    m.deliverPromptDraft("term-1", "hk-1", "Fix the cart", {}, { todoId: "todo-1" });

    expect(m.applyRemoteDraft("term-1", "Fix the cart today", "hk-1")).toBeUndefined();
    expect(m.loadComposerDraft("term-1", "hk-1")?.tabs[0].todoId).toBe("todo-1");
    expect(m.applyRemoteDraft("term-1", "", "hk-1")).toBe("todo-1");
    expect(m.loadComposerDraft("term-1", "hk-1")?.tabs[0].todoId).toBeUndefined();
  });

  it("lets the saved draft go once its prompt is emptied", async () => {
    const m = await import("./composerDrafts");
    m.deliverPromptDraft("term-1", "hk-1", "Fix the cart", {}, { draftId: "d-1" });

    m.applyRemoteDraft("term-1", "Fix the cart today", "hk-1");
    expect(m.loadComposerDraft("term-1", "hk-1")?.tabs[0].draftId).toBe("d-1");
    m.applyRemoteDraft("term-1", "", "hk-1");
    expect(m.loadComposerDraft("term-1", "hk-1")?.tabs[0].draftId).toBeUndefined();
  });

  it("stops delivering once the composer unsubscribes", async () => {
    const m = await import("./composerDrafts");
    const seen: string[] = [];
    const off = m.subscribeInboundPrompt("term-1", (text) => seen.push(text));
    off();

    m.deliverPromptDraft("term-1", "hk-1", "ship it", {});

    expect(seen).toEqual([]);
    expect(m.loadComposerDraft("term-1")?.tabs[0].text).toBe("ship it");
  });
});

describe("deliverPromptDraft with a legacy tab", () => {
  it("keeps the move out of durable storage when the key is a volatile pty id", async () => {
    const persist = await import("./composerDraftPersist");
    const m = await import("./composerDrafts");
    // Tabs written before history keys existed fall back to the pty id, which
    // Rust re-mints every launch.
    m.deliverPromptDraft("web-1", "web-1", "moved in", {});
    vi.advanceTimersByTime(500);

    expect(m.loadComposerDraft("web-1")?.tabs[0].text).toBe("moved in");
    expect(persist.loadPersistedDraft("web-1")).toBeUndefined();
  });
});

describe("insertComposerText", () => {
  it("hands the text to a mounted composer", async () => {
    const m = await import("./composerDrafts");
    const seen: string[] = [];
    m.subscribeComposerInsert("term-1", (text) => seen.push(text));

    expect(m.insertComposerText("term-1", "hk-1", "@src/a.ts ")).toBe(true);
    expect(seen).toEqual(["@src/a.ts "]);
    expect(m.loadComposerDraft("term-1")).toBeUndefined();
  });

  it("joins the parked prompt that is on screen, spaced off its last word", async () => {
    const m = await import("./composerDrafts");
    const other = m.createInputTab();
    other.text = "other";
    const mine = m.createInputTab();
    mine.text = "look at";
    m.saveComposerDraft("term-1", { tabs: [other, mine], activeTabId: mine.id, history: [] }, "hk-1");

    expect(m.insertComposerText("term-1", "hk-1", "@src/a.ts ")).toBe(false);

    const draft = m.loadComposerDraft("term-1", "hk-1");
    expect(draft?.tabs.map((t) => t.text)).toEqual(["other", "look at @src/a.ts "]);
  });

  it("tells a mounted composer when the text is a block", async () => {
    const m = await import("./composerDrafts");
    const seen: [string, boolean][] = [];
    m.subscribeComposerInsert("term-1", (text, block) => seen.push([text, block]));

    m.insertComposerText("term-1", "hk-1", "> hi\n\n", true);
    m.insertComposerText("term-1", "hk-1", "@a.ts ");
    expect(seen).toEqual([
      ["> hi\n\n", true],
      ["@a.ts ", false],
    ]);
  });

  it("puts a block after the parked prompt's text, a blank line apart", async () => {
    const m = await import("./composerDrafts");
    const mine = m.createInputTab();
    mine.text = "keep it in memory  ";
    m.saveComposerDraft("term-1", { tabs: [mine], activeTabId: mine.id, history: [] }, "hk-1");

    expect(m.insertComposerText("term-1", "hk-1", "> use Redis\n\n", true)).toBe(false);

    const draft = m.loadComposerDraft("term-1", "hk-1");
    expect(draft?.tabs.map((t) => t.text)).toEqual(["keep it in memory\n\n> use Redis\n\n"]);
  });

  it("starts a prompt where there is none", async () => {
    const m = await import("./composerDrafts");
    m.insertComposerText("term-1", "hk-1", "@README.md ");
    const draft = m.loadComposerDraft("term-1", "hk-1");
    expect(draft?.tabs.map((t) => t.text)).toEqual(["@README.md "]);
    expect(draft?.activeTabId).toBe(draft?.tabs[0].id);
  });

  it("hands a mounted composer the images with the text", async () => {
    const m = await import("./composerDrafts");
    const seen: Record<string, string>[] = [];
    m.subscribeComposerInsert("term-1", (_text, _block, images) => seen.push(images));

    m.insertComposerText("term-1", "hk-1", "[Image #1]\nPicked\n\n", true, { "1": "/tmp/pick.png" });
    m.insertComposerText("term-1", "hk-1", "@a.ts ");

    expect(seen).toEqual([{ "1": "/tmp/pick.png" }, {}]);
  });

  it("numbers a parked block's image past the prompt's own", async () => {
    const m = await import("./composerDrafts");
    const mine = m.createInputTab();
    mine.text = "see [Image #1] and [Image #2]";
    mine.imagePaths.set(1, "/tmp/a.png");
    mine.imagePaths.set(2, "/tmp/b.png");
    mine.imgCounter = 2;
    m.saveComposerDraft("term-1", { tabs: [mine], activeTabId: mine.id, history: [] }, "hk-1");

    m.insertComposerText("term-1", "hk-1", "[Image #1]\nPicked\n\n", true, { "1": "/tmp/pick.png" });

    const tab = m.loadComposerDraft("term-1", "hk-1")?.tabs[0];
    expect(tab?.text).toBe("see [Image #1] and [Image #2]\n\n[Image #3]\nPicked\n\n");
    expect(tab?.imagePaths.get(3)).toBe("/tmp/pick.png");
    expect(tab?.imagePaths.get(1)).toBe("/tmp/a.png");
    expect(tab?.imgCounter).toBe(3);
  });

  it("gives a new prompt the image under its own token", async () => {
    const m = await import("./composerDrafts");
    m.insertComposerText("term-1", "hk-1", "[Image #1]\nPicked\n\n", true, { "1": "/tmp/pick.png" });
    const tab = m.loadComposerDraft("term-1", "hk-1")?.tabs[0];
    expect(tab?.text).toBe("[Image #1]\nPicked\n\n");
    expect(tab?.imagePaths.get(1)).toBe("/tmp/pick.png");
  });

  it("leaves a token with no image as text", async () => {
    const m = await import("./composerDrafts");
    m.insertComposerText("term-1", "hk-1", "[Image #4] stays", false, { "1": "/tmp/pick.png" });
    const tab = m.loadComposerDraft("term-1", "hk-1")?.tabs[0];
    expect(tab?.text).toBe("[Image #4] stays");
    expect(tab?.imagePaths.size).toBe(0);
  });
});

describe("applyRemoteDraft", () => {
  it("edits the prompt a relaunch left on disk, and leaves the others alone", async () => {
    const before = await import("./composerDrafts");
    before.deliverPromptDraft("pty-1", "hk-1", "Check the cart totals", {});
    before.deliverPromptDraft("pty-1", "hk-1", "Write the release note", {});
    vi.runAllTimers();
    vi.resetModules();

    const m = await import("./composerDrafts");
    m.applyRemoteDraft("pty-9", "Write the release note for 2.4", "hk-1");
    expect(m.loadComposerDraft("pty-9")!.tabs.map((t) => t.text)).toEqual([
      "Check the cart totals",
      "Write the release note for 2.4",
    ]);
    vi.runAllTimers();
    vi.resetModules();
    const again = await import("./composerDrafts");
    expect(again.activePrompt("pty-20", "hk-1")?.text).toBe("Write the release note for 2.4");
  });

  it("starts a prompt where nothing was written", async () => {
    const m = await import("./composerDrafts");
    m.applyRemoteDraft("pty-1", "hello", "hk-1");
    expect(m.activePrompt("pty-1")?.text).toBe("hello");
  });

  it("hands a mounted composer the text", async () => {
    const m = await import("./composerDrafts");
    const seen: string[] = [];
    m.subscribeRemoteDraft("pty-1", (text) => seen.push(text));
    m.applyRemoteDraft("pty-1", "hello", "hk-1");
    expect(seen).toEqual(["hello"]);
    expect(m.loadComposerDraft("pty-1", "hk-1")).toBeUndefined();
  });
});

describe("a to-do's prompt under a recalled message", () => {
  const recalling = () => ({
    id: "t1",
    text: "an old message",
    imagePaths: new Map(),
    imgCounter: 0,
    histIdx: 0,
    stash: { text: "Fix the cart", images: {}, todoId: "todo-1" },
  });

  it("is still held by the box, and let go when the phone writes over it", async () => {
    const m = await import("./composerDrafts");
    m.saveComposerDraft("term-9", { tabs: [recalling()], activeTabId: "t1", history: [] });
    expect(m.composerHoldsTodo("term-9", "term-9", "todo-1")).toBe(true);
    expect(m.activePrompt("term-9")?.stash?.todoId).toBe("todo-1");

    expect(m.applyRemoteDraft("term-9", "typed on the phone")).toBe("todo-1");
    expect(m.composerHoldsTodo("term-9", "term-9", "todo-1")).toBe(false);
  });
});

describe("isLoneBlank", () => {
  it("is a single prompt with nothing in it", async () => {
    const m = await import("./composerDrafts");
    const blank = m.createInputTab();
    expect(m.isLoneBlank([blank])).toBe(true);
    expect(m.isLoneBlank([blank, m.createInputTab()])).toBe(false);
    expect(m.isLoneBlank([m.tabFromPrompt("[Image #1]", { "1": "/a.png" })])).toBe(false);
  });
});
