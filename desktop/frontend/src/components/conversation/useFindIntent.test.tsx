// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { LookedBack } from "../../conversation/useConversationFeed";
import type { ConversationItem } from "../../conversation/types";
import { setFindIntent } from "../../store/conversationFindIntent";
import type { ConversationFind } from "./useConversationFind";
import { useFindIntent } from "./useFindIntent";

const text = (id: string): ConversationItem => ({ id, kind: "text", text: id });
const matches = { current: [] as Range[] };
const lookBack = vi.fn<(words: string) => Promise<LookedBack | null>>();
const showItem = vi.fn();
const close = vi.fn();
const shown = vi.fn();
const show = () => {};
const search = () => {};
const focus = () => {};
let container: HTMLDivElement;
let root: Root;
let items: ConversationItem[];

function Chat({ open, query }: { open: boolean; query: string }) {
  const find = { open, query, matches, show, search, close } as unknown as ConversationFind;
  const list = { items, more: true, loaded: true, error: null } as never;
  useFindIntent(find, "s1", true, focus, { list, loadingEarlier: false, lookBack }, showItem);
  return null;
}

const draw = (open = true, query = "gift card") => act(() => root.render(<Chat open={open} query={query} />));
const settle = () => act(() => new Promise((done) => setTimeout(done, 60)));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  matches.current = [];
  items = [text("z")];
  container = document.createElement("div");
  root = createRoot(container);
  setFindIntent("s1", "gift card");
});

afterEach(() => act(() => root.unmount()));

const finds = (entries: number) =>
  lookBack.mockResolvedValue({
    id: "a",
    entries,
    show: () => {
      shown();
      items = [text("a"), ...items];
    },
  });

it("loads back to words said further back than what the chat shows, once", async () => {
  finds(40);
  draw();
  await settle();
  draw();
  await settle();
  expect(lookBack.mock.calls).toEqual([["gift card"]]);
  expect(shown).toHaveBeenCalledTimes(1);
  expect(close).not.toHaveBeenCalled();
  expect(showItem).not.toHaveBeenCalled();
});

it("goes to words far back with find shut, which would draw everything on the way", async () => {
  finds(3000);
  draw();
  await settle();
  draw(false);
  expect(close).toHaveBeenCalledTimes(1);
  expect(showItem.mock.calls).toEqual([["a"]]);
});

it("looks no further when the words are on show", async () => {
  matches.current = [{} as Range];
  draw();
  await settle();
  expect(lookBack).not.toHaveBeenCalled();
});

it("leaves a reader who moved on to other words where they are", async () => {
  finds(40);
  draw(true, "gift card");
  draw(true, "lamp");
  await settle();
  expect(shown).not.toHaveBeenCalled();
});
