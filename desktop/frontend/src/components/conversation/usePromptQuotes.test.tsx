// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { conversationRows } from "../../conversation/rows";
import type { ConversationItem } from "../../conversation/types";
import { viewRows } from "../../conversation/viewRows";
import type { ChatView } from "../../store/settings";
import type { ConversationRowsPlace } from "./ConversationRows";
import { KeptFolds } from "./keptFolds";
import { usePromptQuotes } from "./usePromptQuotes";

const items: ConversationItem[] = [
  { id: "p", kind: "prompt", text: "Fix it" },
  { id: "m", kind: "text", text: "Looking first." },
  { id: "s", kind: "tool", what: "run", verb: "Ran", state: "done" },
  { id: "a", kind: "text", text: "Fixed." },
];

const toRow = vi.fn((_: string) => true);
const toEntry = vi.fn((_: string) => true);
const place = { current: { toRow, toEntry } as unknown as ConversationRowsPlace };
const leaveEnd = vi.fn();
let kept: KeptFolds;
let quotes: ReturnType<typeof usePromptQuotes>;
let root: Root;

function Probe({ view }: { view: ChatView }) {
  const rows = conversationRows(items, false);
  quotes = usePromptQuotes(items, rows, viewRows(rows, view, (id) => kept.get(id)), kept, place, leaveEnd, "Claude");
  return null;
}

async function goTo(id: string, view: ChatView) {
  await act(async () => root.render(<Probe view={view} />));
  await act(async () => {
    quotes.showItem(id);
    await new Promise((done) => setTimeout(done, 40));
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  kept = new KeptFolds();
  root = createRoot(document.createElement("div"));
});

afterEach(() => act(() => root.unmount()));

it("goes to a reply that shows", async () => {
  await goTo("a", "normal");
  expect(toRow).toHaveBeenCalledWith("a");
  expect(toEntry).not.toHaveBeenCalled();
  expect(kept.anyOpen()).toBe(false);
});

it.each(["normal", "focus"] as const)("opens the work a reply is folded into, in the %s view", async (view) => {
  await goTo("m", view);
  expect(kept.get("work:p")).toBe(true);
  expect(toEntry).toHaveBeenCalledWith("m");
});

it("goes to the reply's own row where work shows its steps", async () => {
  await goTo("m", "detailed");
  expect(toRow).toHaveBeenCalledWith("m");
  expect(toEntry).not.toHaveBeenCalled();
});
