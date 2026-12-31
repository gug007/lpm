// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { notePromptSent, type PendingPrompt } from "./pending";
import type { ConversationFrame, ConversationItem, ConversationPage } from "./types";
import { useConversationFeed } from "./useConversationFeed";
import { usePendingPrompts } from "./usePendingPrompts";

const WINDOW = 80;
// The transcript, as a host reads it out: a watch it doesn't know, or gave up on
// a minute after the chat went out of sight, starts over at the newest entries.
const host = vi.hoisted(() => ({
  entries: [] as ConversationItem[],
  watches: new Map<string, number>(),
  pages: 0,
  unreachable: false,
  /** What a page waits for before it's answered. */
  held: undefined as Promise<void> | undefined,
}));

vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./useCommandPanel", () => ({ useCommandPanel: () => {} }));
vi.mock("../../bridge/commands", () => ({
  AgentConversationPoll: async (watch: string): Promise<ConversationFrame | null> => {
    const sent = host.watches.get(watch);
    host.watches.set(watch, host.entries.length);
    if (sent === undefined) {
      const from = Math.max(0, host.entries.length - WINDOW);
      return { ok: true, reset: true, items: host.entries.slice(from), more: from > 0 };
    }
    return sent === host.entries.length ? null : { ok: true, reset: false, items: host.entries.slice(sent) };
  },
  AgentConversationClose: async (watch: string) => void host.watches.delete(watch),
  AgentConversationPage: async (
    _project: string, _provider: string, _session: string, before: string, _agent?: string, until?: string,
  ): Promise<ConversationPage> => {
    host.pages++;
    if (host.unreachable) throw new Error("Disconnected");
    await host.held;
    const end = host.entries.findIndex((item) => item.id === before);
    const to = until === undefined ? end - WINDOW : host.entries.findIndex((item) => item.id === until);
    const from = Math.max(0, to);
    return { ok: true, items: host.entries.slice(from, end), more: from > 0 };
  },
}));

const session = { provider: "claude" as const, sessionId: "s" };
let chats = 0;
let pending: PendingPrompt[] = [];
let root: Root;

function Chat({ id, active, live }: { id: string; active: boolean; live: boolean }) {
  const feed = useConversationFeed("app", session, { active, live });
  pending = usePendingPrompts("t1", feed, { live, active, panels: null, provider: "claude", sessionId: id }).pending;
  return null;
}

let id = "";
const show = (live: boolean, active = true) => act(async () => root.render(<Chat id={id} active={active} live={live} />));
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const says = () => pending.map((prompt) => [prompt.text, prompt.failed]);
const prompt = (text: string) => host.entries.push({ id: `p${host.entries.length}`, kind: "prompt", text, at: Date.now() });
const work = (steps: number) => {
  for (let i = 0; i < steps; i++) host.entries.push({ id: `t${host.entries.length}`, kind: "text", text: "Step", at: Date.now() });
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  Object.assign(host, { entries: [], pages: 0, unreachable: false, held: undefined });
  host.watches.clear();
  id = `away${chats++}`;
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

// Sends "continue" and leaves before the chat is read again.
async function sendAndLeave() {
  await show(false);
  act(() => notePromptSent("t1", "continue"));
  await show(false, false);
}

async function comeBack() {
  host.watches.clear();
  await show(false);
  await wait(20_000);
}

it("knows a prompt landed while the chat was out of sight, however much came after it", async () => {
  prompt("yes");
  work(20);
  await sendAndLeave();
  prompt("continue");
  await wait(120_000);
  work(200);
  await comeBack();
  expect(says()).toEqual([]);
});

it("knows the one that began the conversation landed", async () => {
  await sendAndLeave();
  prompt("continue");
  await wait(120_000);
  work(200);
  await comeBack();
  expect(says()).toEqual([]);
});

it("knows one landed when the chat was closed, not only out of sight", async () => {
  prompt("yes");
  await sendAndLeave();
  act(() => root.unmount());
  root = createRoot(document.createElement("div"));
  prompt("continue");
  await wait(120_000);
  work(200);
  await comeBack();
  expect(says()).toEqual([]);
});

it("says one never landed when nothing it wasn't shown has it either", async () => {
  prompt("continue");
  await wait(600_000);
  prompt("yes");
  await sendAndLeave();
  await wait(120_000);
  work(200);
  await comeBack();
  expect(says()).toEqual([["continue", true]]);
});

it("says nothing of a prompt while the chat is out of sight", async () => {
  prompt("yes");
  await sendAndLeave();
  await wait(60_000);
  expect(says()).toEqual([["continue", undefined]]);
  prompt("continue");
  await show(false);
  expect(says()).toEqual([]);
});

it("reads back only for a prompt that can have landed further back", async () => {
  prompt("yes");
  await show(false);
  work(200);
  await comeBack();
  expect(host.pages).toBe(0);

  act(() => notePromptSent("t1", "continue"));
  await show(false, false);
  prompt("continue");
  work(10);
  await comeBack();
  expect([says(), host.pages]).toEqual([[], 0]);
});

it("asks again for what couldn't be read, and says nothing of the prompt until then", async () => {
  prompt("yes");
  await sendAndLeave();
  prompt("continue");
  await wait(120_000);
  work(200);
  host.unreachable = true;
  await comeBack();
  expect(host.pages).toBeGreaterThan(1);
  expect(says()).toEqual([["continue", undefined]]);

  host.unreachable = false;
  await wait(2_000);
  expect(says()).toEqual([]);
});

it("still looks for one in a chat left again before the rest was read", async () => {
  prompt("yes");
  await sendAndLeave();
  prompt("continue");
  await wait(120_000);
  work(200);
  host.unreachable = true;
  await comeBack();
  act(() => root.unmount());
  root = createRoot(document.createElement("div"));
  host.unreachable = false;
  await comeBack();
  expect(says()).toEqual([]);
});

// The pages come once `answer` is called.
function holdPages(): () => Promise<void> {
  let answer = () => {};
  host.held = new Promise((resolve) => (answer = resolve));
  return () => act(async () => answer());
}

it("doesn't show one the list has as still on its way while the rest is read", async () => {
  prompt("yes");
  await sendAndLeave();
  await wait(120_000);
  work(100);
  prompt("continue");
  work(10);
  const answer = holdPages();
  host.watches.clear();
  await show(true);
  expect(host.pages).toBe(1);
  expect(says()).toEqual([]);
  await answer();
  expect(says()).toEqual([]);
});

it("knows one the agent wrote down in other words, after more than the list has", async () => {
  prompt("yes");
  await sendAndLeave();
  await wait(120_000);
  work(100);
  prompt("continue, reworded");
  work(10);
  await comeBack();
  expect(says()).toEqual([]);
});

it("takes no entry from before a prompt was sent for it", async () => {
  prompt("yes");
  await sendAndLeave();
  prompt("continue");
  prompt("typed in the terminal");
  await wait(120_000);
  work(200);
  const answer = holdPages();
  host.watches.clear();
  await show(false);
  act(() => notePromptSent("t1", "and the prices"));
  await answer();
  expect(says()).toEqual([["and the prices", undefined]]);
  await wait(20_000);
  expect(says()).toEqual([["and the prices", true]]);
});
