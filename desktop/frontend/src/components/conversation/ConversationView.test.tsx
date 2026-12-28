// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnswerVideo } from "../../conversation/answerVideo";
import type { ConversationList } from "../../conversation/list";
import type { ConversationItem, ToolItem } from "../../conversation/types";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";

const seen = vi.hoisted(() => ({ answers: 0, lookups: 0, list: null as unknown as ConversationList }));

vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));
vi.mock("../../highlight", () => ({ ensureLang: async () => false, tokenizeLines: async () => [] }));
vi.mock("../../agentDialogScreen", () => ({ readAgentDialog: () => null, useAgentDialog: () => null }));
vi.mock("../terminal/fileIndex", () => ({
  loadFileIndex: async () => {
    seen.lookups++;
    return { byName: new Set(["FileViewer.tsx"]) };
  },
}));
vi.mock("../../conversation/useConversationFeed", () => ({
  useConversationFeed: (_project: string, _session: unknown, pace: { live: boolean }) => ({
    list: seen.list,
    live: pace.live,
    loadingEarlier: false,
    loadEarlier: () => {},
  }),
}));
vi.mock("./ConversationMarkdown", async (original) => {
  const { ConversationMarkdown } = await original<typeof import("./ConversationMarkdown")>();
  return {
    ConversationMarkdown: (props: { text: string }) => {
      seen.answers++;
      return ConversationMarkdown(props);
    },
  };
});

import { fakeLayout } from "./fakeLayout";
import { TabConversation } from "./TabConversation";

const TURNS = 12;

function conversation(): ConversationItem[] {
  const items: ConversationItem[] = [];
  let at = Date.UTC(2026, 11, 1, 9);
  for (let t = 0; t < TURNS; t++) {
    items.push({ id: `p${t}`, at: (at += 60_000), kind: "prompt", text: `Fix the viewer ${t}` });
    items.push({ id: `r${t}`, at: (at += 500), kind: "tool", what: "read", verb: "Read", subject: "a.ts", state: "done" });
    items.push({ id: `e${t}`, at: (at += 500), kind: "tool", what: "edit", verb: "Edited", subject: "b.ts", state: "done" });
    items.push({ id: `a${t}`, at: (at += 500), kind: "text", text: `Changed **FileViewer.tsx** in turn ${t}.` });
  }
  return items;
}

const working: PaneAgentStatus = { state: "working", since: Date.UTC(2026, 11, 1, 12) };

let container: HTMLDivElement;
let root: Root;

// A screen tall enough for every row to be drawn.
let unlay: () => void;
beforeAll(() => (unlay = fakeLayout({ viewport: 10_000, row: 40 })));
afterAll(() => unlay());

function draw(props: { status?: PaneAgentStatus | null; label?: string } = {}) {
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
      status={props.status ?? null}
      visible
      focused
      onReviewChanges={() => {}}
      label={props.label ?? "Claude"}
      canFork
      canForkCopy
      onFork={() => {}}
      onForkCopy={() => {}}
    />,
  );
}

async function settle(change: () => void) {
  seen.answers = 0;
  seen.lookups = 0;
  await act(async () => {
    change();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  seen.list = { items: conversation(), more: false, loaded: true };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await settle(() => draw());
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("ConversationView", () => {
  it("leaves the answers alone when the pane draws again with new callbacks or a new label", async () => {
    await settle(() => draw());
    expect(seen.answers).toBe(0);
    await settle(() => draw({ label: "Claude · viewer fix" }));
    expect(seen.answers).toBe(0);
    expect(seen.lookups).toBe(0);
  });

  it("draws again only the last turn when the agent starts or stops", async () => {
    const next: ConversationItem = { id: "p-next", at: Date.UTC(2026, 11, 1, 12), kind: "prompt", text: "And the tests" };
    await settle(() => {
      seen.list = { ...seen.list, items: [...seen.list.items, next] };
      draw({ status: working });
    });
    expect(seen.answers).toBeLessThan(TURNS / 2);
    expect(seen.lookups).toBeLessThan(TURNS / 2);
    await settle(() => draw({ status: null }));
    expect(seen.answers).toBeLessThan(TURNS / 2);
  });

  it("keeps the turn the agent finished folded until its next prompt is read", async () => {
    const folds = () => [...container.querySelectorAll("button")].filter((b) => b.textContent?.startsWith("Worked")).length;
    expect(folds()).toBe(TURNS);
    await settle(() => draw({ status: working }));
    expect(folds()).toBe(TURNS);
    expect(seen.answers).toBe(0);
    await settle(() => {
      seen.list = { ...seen.list, items: [...seen.list.items, { id: "r-more", kind: "tool", what: "read", verb: "Read", subject: "c.ts", state: "done" }] };
      draw({ status: working });
    });
    expect(folds()).toBe(TURNS - 1);
  });

  it("keeps a prompt the transcript has before the status does waiting on its answer", async () => {
    const asked: PaneAgentStatus = { state: "needs-you", since: Date.UTC(2026, 11, 1, 11) };
    const awaiting = () => container.querySelector('[class*="animate-pulse"]') !== null;
    const needsYou = () => container.textContent?.includes("needs you") ?? false;
    await settle(() => draw({ status: asked }));
    expect(needsYou()).toBe(true);
    expect(awaiting()).toBe(false);
    const next: ConversationItem = { id: "p-next", at: Date.UTC(2026, 11, 1, 12), kind: "prompt", text: "Yes, go ahead" };
    await settle(() => {
      seen.list = { ...seen.list, items: [...seen.list.items, next] };
      draw({ status: asked });
    });
    expect(awaiting()).toBe(true);
    expect(needsYou()).toBe(false);
    await settle(() => draw({ status: working }));
    expect(awaiting()).toBe(false);
    expect(container.textContent).toContain("Working");
    await settle(() => draw({ status: { state: "done", since: working.since, until: Date.UTC(2026, 11, 1, 12, 1) } }));
    expect(awaiting()).toBe(false);
  });

  it("shows the question the agent waits on once: on its card, then as a step with the answer", async () => {
    const ask = (more: Partial<ToolItem>): ConversationItem => ({
      id: "q1", kind: "tool", what: "other", verb: "Asking", subject: "Which one?", state: "running", ...more,
    });
    const next: ConversationItem = { id: "p-next", at: Date.UTC(2026, 11, 1, 12), kind: "prompt", text: "Fix it" };
    const before = seen.list.items;
    await settle(() => {
      seen.list = { ...seen.list, items: [...before, next, ask({})] };
      draw({ status: { state: "needs-you", since: Date.UTC(2026, 11, 1, 12) } });
    });
    expect(container.textContent).toContain("Fix it");
    expect(container.textContent).not.toContain("Asking");
    await settle(() => {
      seen.list = { ...seen.list, items: [...before, next, ask({ verb: "Asked", state: "done", note: "The first" })] };
      draw({ status: working });
    });
    expect(container.textContent).toContain("Which one?");
    expect(container.textContent).toContain("The first");
  });

  it("docks a closing question only when it offers answers, though the composer takes the answer either way", async () => {
    const row = () => container.querySelector('section[aria-label="Claude\'s question"]');
    const endingOn = (text: string) => {
      seen.list = { ...seen.list, items: [...seen.list.items, { id: "q", at: Date.UTC(2026, 11, 1, 12), kind: "text", text }] };
    };
    const { useConversationAsked } = await import("../../store/conversationAsked");
    let composerAsked = false;
    function Probe() {
      composerAsked = useConversationAsked("tab");
      return null;
    }
    const probe = createRoot(document.createElement("div"));

    await settle(() => {
      endingOn("Перенести всё в main? Старые ветки заодно почистить?");
      draw();
      probe.render(<Probe />);
    });
    expect(row()).toBeNull();
    expect(composerAsked).toBe(true);

    await settle(() => {
      seen.list = { ...seen.list, items: seen.list.items.slice(0, -1) };
      endingOn("Tests pass. Should I push it?");
      draw();
    });
    expect(row()!.textContent).toContain("Push it?");
    expect([...row()!.querySelectorAll("button:not([aria-expanded])")].map((button) => button.textContent)).toEqual(["Yes", "No", "Something else…"]);
    // Out of the list that scrolls, so it stays wherever the reader goes.
    expect(row()!.closest(".overflow-y-auto:not(section)")).toBeNull();
    act(() => probe.unmount());
  });

  it("leaves an agent's own chat for main's when an answer's video is asked for", async () => {
    const { setOpenAgent, useOpenAgent } = await import("../../store/agentTray");
    const { useAnswerVideoStore } = await import("../../store/answerVideo");
    const agent: ConversationItem = {
      id: "g1", kind: "tool", what: "other", verb: "Ran an agent", subject: "Check the viewer", state: "done", agent: { steps: 2 },
    };
    const video: AnswerVideo = { id: "v1", item: "a0", depth: "steps", quality: "normal", stage: "ready", step: 3, startedAt: 0 };
    let open: string | undefined;
    function Probe() {
      open = useOpenAgent("term")?.id;
      return null;
    }
    const probe = createRoot(document.createElement("div"));
    await settle(() => {
      seen.list = { ...seen.list, items: [...seen.list.items, agent], videos: [video] };
      draw();
      probe.render(<Probe />);
    });
    await settle(() => setOpenAgent("term", { id: "g1", name: "Check the viewer", working: false }));
    expect(open).toBe("g1");
    await settle(() => useAnswerVideoStore.setState({ open: "v1", find: "v1" }));
    expect(open).toBeUndefined();
    expect(useAnswerVideoStore.getState()).toEqual({ open: "v1", find: null });
    act(() => probe.unmount());
    useAnswerVideoStore.setState({ open: null });
  });

  it("leaves a prompt it opened on unanswered", async () => {
    const next: ConversationItem = { id: "p-next", at: Date.UTC(2026, 11, 1, 12), kind: "prompt", text: "And the tests" };
    act(() => root.unmount());
    seen.list = { ...seen.list, items: [...seen.list.items, next] };
    root = createRoot(container);
    await settle(() => draw({ status: { state: "done", since: null, until: Date.UTC(2026, 11, 1, 11) } }));
    expect(container.querySelector('[class*="animate-pulse"]')).toBeNull();
  });
});
