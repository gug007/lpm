// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { keepLeftPlace } from "../../conversation/leftPlace";
import type { ConversationList } from "../../conversation/list";
import { notePromptSent, sendWhenDue, sendWithoutScrolling, type PendingPrompt } from "../../conversation/pending";
import type { ConversationItem } from "../../conversation/types";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";

const feed = vi.hoisted(() => ({ list: null as unknown as ConversationList }));

vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));
vi.mock("../../highlight", () => ({ ensureLang: async () => false, tokenizeLines: async () => [] }));
vi.mock("../../agentDialogScreen", () => ({ readAgentDialog: () => null, useAgentDialog: () => null }));
vi.mock("../terminal/fileIndex", () => ({ loadFileIndex: async () => ({ byName: new Set() }) }));
vi.mock("../../conversation/useConversationFeed", () => ({
  useConversationFeed: (_project: string, _session: unknown, pace: { live: boolean }) => ({
    list: feed.list,
    live: pace.live,
    loadingEarlier: false,
    loadEarlier: () => {},
  }),
}));

import { fakeLayout } from "./fakeLayout";
import { TabConversation } from "./TabConversation";
import type { ConversationScroll } from "./useConversationScroll";
import { useSentPrompts } from "./useSentPrompts";

const VIEWPORT = 400;
const ROW = 40;
const working: PaneAgentStatus = { state: "working", since: Date.UTC(2026, 11, 1, 12) };

// Finished turns, then one still going whose words and steps fill more than a screen.
function conversation(): ConversationItem[] {
  const items: ConversationItem[] = [];
  let at = Date.UTC(2026, 11, 1, 9);
  for (let t = 0; t < 20; t++) {
    items.push({ id: `p${t}`, at: (at += 60_000), kind: "prompt", text: `Fix the viewer ${t}` });
    items.push({ id: `a${t}`, at: (at += 500), kind: "text", text: `Changed it in turn ${t}.` });
  }
  items.push({ id: "live", at: (at += 60_000), kind: "prompt", text: "Now the tests" });
  for (let s = 0; s < 30; s++) {
    items.push({ id: `say${s}`, at: (at += 500), kind: "text", text: `Looking at test ${s}.` });
    items.push({ id: `run${s}`, at: (at += 500), kind: "tool", what: "run", verb: "Ran", subject: "npm test", state: "done" });
  }
  return items;
}

let unlay: () => void;
beforeAll(() => (unlay = fakeLayout({ viewport: VIEWPORT, row: ROW })));
afterAll(() => unlay());

let container: HTMLDivElement;
let root: Root;

const scroller = () => container.querySelector<HTMLElement>(".overflow-y-auto")!;
const atEnd = () => scroller().scrollHeight - scroller().scrollTop - VIEWPORT < 40;
const rowTop = (id: string) => {
  const row = container.querySelector<HTMLElement>(`[data-row="${id}"]`);
  return row && parseFloat(row.style.top) - scroller().scrollTop;
};
const pill = () => container.querySelector('button[aria-label*="Scroll to latest"]')?.textContent ?? null;

const draw = () =>
  root.render(
    <TabConversation
      paneId="pane"
      terminalId="term"
      historyKey="tab"
      projectName="app"
      projectLabel="app"
      cwd="/app"
      sshRoot=""
      session={{ provider: "claude", sessionId: "s" }}
      launchCmd="claude --resume s"
      startCmd="claude --resume s"
      status={working}
      visible
      focused
      onReviewChanges={() => {}}
      label="Claude"
      canFork
      canForkCopy
      onFork={() => {}}
      onForkCopy={() => {}}
    />,
  );

// The list goes on correcting its place for a few frames, and happy-dom tells
// of no scroll it makes.
async function settle(change: () => void) {
  await act(async () => change());
  await act(async () => {
    for (let frame = 0; frame < 6; frame++) {
      scroller()?.dispatchEvent(new Event("scroll"));
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  });
}

const readAt = (id: string) =>
  settle(() => {
    scroller().dispatchEvent(new WheelEvent("wheel", { deltaY: -10 }));
    scroller().scrollTop = parseFloat(container.querySelector<HTMLElement>(`[data-row="${id}"]`)!.style.top) - 100;
  });

const lands = (id: string, text: string) =>
  settle(() => {
    feed.list = { ...feed.list, items: [...feed.list.items, { id, kind: "prompt", text }] };
    draw();
  });

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  keepLeftPlace("tab", null);
  feed.list = { items: [], more: false, loaded: false };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await settle(draw);
  await settle(() => {
    feed.list = { items: conversation(), more: false, loaded: true };
    draw();
  });
  expect(atEnd()).toBe(true);
  await settle(() => (scroller().scrollTop -= 600));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("a prompt sent while scrolled up", () => {
  it("takes the reader to the end", async () => {
    expect(atEnd()).toBe(false);
    await settle(() => notePromptSent("term", "also the docs"));
    expect(atEnd()).toBe(true);
  });

  it("sent without scrolling leaves what they read where it is, once it lands too", async () => {
    await readAt("say24");
    const top = rowTop("say24");
    expect(top).toBe(100);
    await settle(() => sendWithoutScrolling(() => notePromptSent("term", "also the docs")));
    expect(rowTop("say24")).toBe(top);
    expect(pill()).toBe("Sent");

    await lands("queued", "also the docs");
    expect(rowTop("say24")).toBe(top);
    expect(atEnd()).toBe(false);
  });

  it("folds the turn they were in once they're back at the end", async () => {
    await readAt("say24");
    await settle(() => sendWithoutScrolling(() => notePromptSent("term", "also the docs")));
    await lands("queued", "also the docs");
    expect(container.querySelector('[data-row="work:live"]')).toBeNull();
    await settle(() => container.querySelector<HTMLButtonElement>('button[aria-label*="Scroll to latest"]')!.click());
    expect(atEnd()).toBe(true);
    expect(container.querySelector('[data-row="work:live"]')).not.toBeNull();
  });

  it("goes back to the end for the next prompt sent as usual", async () => {
    await readAt("say24");
    await settle(() => sendWithoutScrolling(() => notePromptSent("term", "also the docs")));
    await settle(() => notePromptSent("term", "and the changelog"));
    expect(atEnd()).toBe(true);
  });
});

describe("a prompt that waited while the agent worked", () => {
  it("leaves a reader who scrolled up since where they are, in the turn they read", async () => {
    await settle(() => notePromptSent("term", "also the docs"));
    expect(atEnd()).toBe(true);
    await readAt("say24");
    expect(rowTop("say24")).toBe(100);
    await lands("queued", "also the docs");
    expect(rowTop("say24")).toBe(100);
    expect(atEnd()).toBe(false);

    await settle(() => container.querySelector<HTMLButtonElement>('button[aria-label*="Scroll to latest"]')!.click());
    expect(atEnd()).toBe(true);
    expect(container.querySelector('[data-row="work:live"]')).not.toBeNull();
  });

  it("leaves them there for one sent from elsewhere too", async () => {
    await readAt("say24");
    await lands("phone", "from the phone");
    expect(rowTop("say24")).toBe(100);
  });

  it("is shown landing to a reader who stayed at the end", async () => {
    await settle(() => notePromptSent("term", "also the docs"));
    await lands("queued", "also the docs");
    expect(atEnd()).toBe(true);
  });

  it("goes out from lpm's queue without moving a reader who scrolled up", async () => {
    await readAt("say24");
    await settle(() => sendWhenDue(() => notePromptSent("term", "also the docs")));
    expect(rowTop("say24")).toBe(100);
    expect(pill()).not.toBe("Sent");
    await lands("queued", "also the docs");
    expect(rowTop("say24")).toBe(100);
  });

  it("goes out from lpm's queue in sight of a reader at the end", async () => {
    await settle(() => (scroller().scrollTop = scroller().scrollHeight));
    await settle(() => sendWhenDue(() => notePromptSent("term", "also the docs")));
    expect(atEnd()).toBe(true);
    await lands("queued", "also the docs");
    expect(atEnd()).toBe(true);
  });
});

it("takes the reader to the end for one sent again in place of the one that failed", () => {
  const scroll = { atEnd: false, jumpToEnd: vi.fn(), keepToEnd: vi.fn(), stay: vi.fn() };
  const prompt = (id: string, failed?: boolean): PendingPrompt => ({ id, text: "go", at: 0, queued: false, failed });
  function Sent({ pending }: { pending: PendingPrompt[] }) {
    useSentPrompts(pending, scroll as unknown as ConversationScroll, undefined, () => {});
    return null;
  }
  const other = createRoot(document.createElement("div"));
  act(() => other.render(<Sent pending={[prompt("pending:1", true)]} />));
  expect(scroll.jumpToEnd).not.toHaveBeenCalled();
  act(() => other.render(<Sent pending={[prompt("pending:2")]} />));
  expect(scroll.jumpToEnd).toHaveBeenCalledTimes(1);
  act(() => other.render(<Sent pending={[]} />));
  expect(scroll.jumpToEnd).toHaveBeenCalledTimes(1);
  act(() => other.unmount());
});

it("stays at the end when it's sent without scrolling from there", async () => {
  await settle(() => (scroller().scrollTop = scroller().scrollHeight));
  expect(atEnd()).toBe(true);
  await settle(() => sendWithoutScrolling(() => notePromptSent("term", "also the docs")));
  await lands("queued", "also the docs");
  expect(atEnd()).toBe(true);
});
