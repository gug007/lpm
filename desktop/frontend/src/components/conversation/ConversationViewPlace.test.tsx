// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { notePromptSent } from "../../conversation/pending";
import type { ConversationItem } from "../../conversation/types";
import { newsOpened, openNews, useAgentNews } from "../../store/agentNews";
import { useAnswerVideoStore } from "../../store/answerVideo";
import { findIntents } from "../../store/conversationFindIntent";
import { useSettingsStore } from "../../store/settings";
import { useTTSStore } from "../../store/tts";

const feed = vi.hoisted(() => ({
  all: [] as ConversationItem[],
  from: 0,
  hidden: false,
  caughtUp: true,
  squeezed: false,
  long: undefined as string | undefined,
  videos: undefined as unknown,
  look: undefined as unknown as (sought: { entry: string }) => Promise<unknown>,
  loadEarlier: () => {},
}));
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));
vi.mock("../../highlight", () => ({ ensureLang: async () => false, tokenizeLines: async () => [], tokenStyle: () => undefined }));
vi.mock("../../agentDialogScreen", () => ({ readAgentDialog: () => null, useAgentDialog: () => null }));
vi.mock("../terminal/fileIndex", () => ({ loadFileIndex: async () => ({ byName: new Set() }) }));
vi.mock("./ConversationRowView", () => ({ ConversationRowView: ({ row }: { row: { id: string } }) => <p data-entry={row.id}>{row.id}</p> }));
vi.mock("../../conversation/useConversationFeed", async () => {
  const { useEffect, useState } = await import("react");
  return {
    useConversationFeed: () => {
      const [reads, redraw] = useState(0);
      useEffect(() => redraw(1), []);
      return {
        list: reads ? { items: feed.all.slice(feed.from), more: feed.from > 0, loaded: true, videos: feed.videos } : { items: [], more: false, loaded: false },
        live: false,
        caughtUp: reads > 0 && feed.caughtUp,
        loadingEarlier: false,
        loadEarlier: feed.loadEarlier,
        look: async (sought: { entry: string }) => {
          await feed.look(sought);
          const at = feed.all.findIndex((item) => item.id === sought.entry);
          return { id: feed.all[at]?.id, entries: feed.all.length, show: () => redraw((n) => ((feed.from = 0), n + 1)) };
        },
      };
    },
  };
});

import { fakeLayout } from "./fakeLayout";
import { TabConversation } from "./TabConversation";

const ROW = 40;
const PANE = 400;
const entry = (i: number): ConversationItem => ({ id: `a${i}`, kind: i % 2 ? "text" : "prompt", text: `Entry ${i}.` });

// happy-dom's never says a size, which the list goes by once a row is drawn.
class Sizes {
  private gone = false;
  constructor(private tell: ResizeObserverCallback) {}
  observe(target: HTMLElement) {
    queueMicrotask(() => {
      const blockSize = target.dataset.row === undefined ? target.clientHeight : target.offsetHeight;
      if (!this.gone) this.tell([{ target, borderBoxSize: [{ blockSize, inlineSize: 600 }] }] as never, this as never);
    });
  }
  unobserve() {}
  disconnect() {
    this.gone = true;
  }
}

let host: HTMLDivElement;
let root: Root;
let unlay: () => void;
beforeAll(() => {
  vi.stubGlobal("ResizeObserver", Sizes);
  unlay = fakeLayout({ viewport: PANE, row: ROW });
  const shown = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight")!;
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { ...shown, get: () => (feed.hidden ? 0 : PANE) });
  const held = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollHeight")!;
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    ...held,
    get(this: HTMLElement) {
      return feed.hidden ? 0 : held.get!.call(this) + (feed.squeezed ? 200 : 0);
    },
  });
  const tall = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")!;
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    ...tall,
    get(this: HTMLElement) {
      return feed.long !== undefined && this.dataset.row === feed.long ? 2000 : tall.get!.call(this);
    },
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const row = this.closest<HTMLElement>("[data-row]");
    const y = row ? (parseFloat(row.style.top) || 0) - scroller().scrollTop : 0;
    return DOMRect.fromRect({ y, width: 600, height: row ? row.offsetHeight : PANE });
  });
});
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  unlay();
});

const scroller = () => host.querySelector<HTMLElement>("[data-rows]")!.parentElement!;
const settle = () =>
  act(async () => {
    for (let frame = 0; frame < 6; frame++) {
      if (host.querySelector("[data-rows]")) scroller().dispatchEvent(new Event("scroll"));
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  });
const draw = async (tab: string, visible = true) => {
  await act(async () =>
    root.render(
      <TabConversation
        key={tab} paneId="pane" terminalId={`term-${tab}`} historyKey={tab} projectName="app" projectLabel="app" cwd="/app" sshRoot=""
        session={{ provider: "claude", sessionId: tab }} launchCmd="claude" startCmd="claude" status={null} visible={visible} focused
        onReviewChanges={() => {}} label="Claude" canFork={false} canForkCopy={false} onFork={() => {}} onForkCopy={() => {}}
      />,
    ),
  );
  await settle();
};
const scrollTo = async (top: number) => {
  scroller().dispatchEvent(new WheelEvent("wheel"));
  scroller().scrollTop = top;
  await settle();
};
const reading = () => {
  const row = [...host.querySelectorAll<HTMLElement>("[data-row]")].find((row) => row.getBoundingClientRect().bottom > 0)!;
  return { row: row.dataset.row!, top: row.getBoundingClientRect().top };
};
const shownAt = (id: string) => host.querySelector(`[data-row="${id}"]`)?.getBoundingClientRect().top;
const atEnd = () => scroller().scrollHeight - scroller().scrollTop - PANE < 1;
const jump = () => host.querySelector('button[aria-label="Scroll to latest"]')?.textContent;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  useAgentNews.setState({ opened: null });
  useSettingsStore.setState({ chatView: undefined });
  Object.assign(feed, { all: Array.from({ length: 100 }, (_, i) => entry(i)), from: 0, hidden: false, caughtUp: true, squeezed: false, long: undefined, videos: undefined, look: async () => {}, loadEarlier: vi.fn() });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await draw("one");
});

afterEach(async () => {
  await scrollTo(1e6);
  act(() => root.unmount());
  host.remove();
});

it("opens where the reader left it when they come back to its tab", async () => {
  expect(atEnd()).toBe(true);
  await scrollTo(1215);
  const was = reading();
  await draw("two");
  expect(atEnd()).toBe(true);
  await draw("one");
  expect(shownAt(was.row)).toBe(was.top);
});

it("opens inside the long answer they were reading, not at its end", async () => {
  feed.long = "a99";
  await draw("two");
  await draw("one");
  await scrollTo(scroller().scrollTop - 900);
  const was = reading();
  expect(was).toEqual({ row: "a99", top: -700 });
  await draw("two");
  await draw("one");
  expect(shownAt("a99")).toBe(-700);
  expect(atEnd()).toBe(false);
});

it("stays there when more came in meanwhile, and says how much", async () => {
  await scrollTo(1215);
  const was = reading();
  await draw("two");
  feed.all = [...feed.all, entry(100), entry(101), entry(102)];
  await draw("one");
  expect(shownAt(was.row)).toBe(was.top);
  expect(jump()).toContain("3 new");
  await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Scroll to latest"]')!.click());
  await settle();
  expect(atEnd()).toBe(true);
});

it("opens at the end for a reader who left from there", async () => {
  await scrollTo(1215);
  await draw("two");
  await draw("one");
  await scrollTo(1e6);
  await draw("two");
  await draw("one");
  expect(atEnd()).toBe(true);
});

it("opens at the end for a reader who left from there while the next tab was already laid out beside it", async () => {
  feed.squeezed = true;
  await act(async () => root.render(<p />));
  feed.squeezed = false;
  feed.all = [...feed.all, entry(100), entry(101), entry(102)];
  await draw("one");
  expect(atEnd()).toBe(true);
});

it("goes by where the reader was when its project went out of sight, not by an older place", async () => {
  await scrollTo(1215);
  await draw("two");
  await draw("one");
  await scrollTo(2015);
  const was = reading();
  // The last look at the page is on the way out, before it's hidden.
  await draw("one", false);
  feed.hidden = true;
  scroller().scrollTop = 0;
  await settle();
  await draw("two", false);
  feed.hidden = false;
  await draw("one");
  expect(shownAt(was.row)).toBe(was.top);
});

it("loads back to a place further up than what's loaded, asking once", async () => {
  await scrollTo(815);
  const was = reading();
  await draw("two");
  feed.from = 60;
  feed.look = vi.fn(async () => {});
  await draw("one");
  expect(feed.look).toHaveBeenCalledExactlyOnceWith({ entry: was.row });
  expect(feed.loadEarlier).not.toHaveBeenCalled();
  expect(shownAt(was.row)).toBe(was.top);
});

it("waits for its project to be on screen to open where the reader was", async () => {
  await scrollTo(1215);
  const was = reading();
  await draw("two");
  feed.hidden = true;
  await draw("one", false);
  expect(host.querySelector("[data-rows]")).toBeNull();
  feed.hidden = false;
  await draw("one");
  expect(shownAt(was.row)).toBe(was.top);
});

describe("while it's still loading back to the place", () => {
  let found: () => void;
  beforeEach(async () => {
    await scrollTo(815);
    await draw("two");
    feed.from = 60;
    feed.look = () => new Promise<void>((resolve) => (found = resolve));
  });
  const loadedBack = async () => {
    await act(async () => found());
    await settle();
  };

  it("goes to the end with a prompt the reader sends", async () => {
    await draw("one");
    await act(async () => notePromptSent("term-one", "Try it again"));
    await settle();
    expect(atEnd()).toBe(true);
    await loadedBack();
    expect(atEnd()).toBe(true);
  });

  it("brings a video asked for into view once there are rows to bring", async () => {
    feed.videos = [{ id: "v", item: "a75" }];
    useAnswerVideoStore.setState({ find: "v" });
    await draw("one");
    expect(useAnswerVideoStore.getState().find).toBe("v");
    await loadedBack();
    expect(useAnswerVideoStore.getState().find).toBeNull();
    expect(shownAt("a75")).toBeGreaterThanOrEqual(0);
    expect(shownAt("a75")).toBeLessThan(PANE);
  });
});

describe("opened from its agent's notification", () => {
  const BAR = 12 + 33;
  beforeEach(async () => {
    await scrollTo(1215);
  });

  it("shows the new answer, not the place the reader left", async () => {
    await draw("two");
    feed.all = [...feed.all, entry(100), entry(101)];
    openNews("term-one");
    await draw("one");
    expect(atEnd()).toBe(true);
    expect(shownAt("a101")).toBeLessThan(PANE);
  });

  it("starts at the first line of one too long to see whole", async () => {
    await draw("two");
    feed.all = [...feed.all, entry(100), entry(101)];
    feed.long = "a101";
    openNews("term-one");
    await draw("one");
    expect(shownAt("a101")).toBe(BAR);
  });

  it("does so for a chat kept in a project out of sight, once the answer is read", async () => {
    await draw("one", false);
    feed.caughtUp = false;
    openNews("term-one");
    await draw("one");
    expect(atEnd()).toBe(true);
    expect(newsOpened(useAgentNews.getState(), "term-one")).toBe(true);
    feed.all = [...feed.all, entry(100), entry(101)];
    feed.long = "a101";
    feed.caughtUp = true;
    await draw("one");
    expect(shownAt("a101")).toBe(BAR);
    expect(newsOpened(useAgentNews.getState(), "term-one")).toBe(false);
  });

  it("is for that once, and for that tab", async () => {
    const was = reading();
    await draw("two");
    openNews("term-other");
    await draw("one");
    expect(shownAt(was.row)).toBe(was.top);
    openNews("term-one");
    await draw("two");
    await draw("one");
    expect(atEnd()).toBe(true);
    await scrollTo(1215);
    const then = reading();
    await draw("two");
    await draw("one");
    expect(shownAt(then.row)).toBe(then.top);
  });
});

it("leaves a chat opened from a search to its words", async () => {
  await scrollTo(1215);
  const was = reading();
  await draw("two");
  findIntents.set("one", { query: "Entry 99" });
  await draw("one");
  expect(shownAt(was.row)).toBeLessThan(-PANE);
  findIntents.take("one");
});

it("leaves a chat being read aloud to the words being read", async () => {
  await scrollTo(1215);
  await draw("two");
  useTTSStore.setState({ status: "playing", origin: { projectName: "app", terminalId: "term-one", label: "Claude" } });
  await draw("one");
  expect(atEnd()).toBe(true);
  useTTSStore.setState({ status: "idle", origin: null });
});
