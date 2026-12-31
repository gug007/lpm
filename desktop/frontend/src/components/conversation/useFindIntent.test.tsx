// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { LookedBack, Sought } from "../../conversation/useConversationFeed";
import type { ConversationItem } from "../../conversation/types";
import { findIntents } from "../../store/conversationFindIntent";
import type { ConversationFind } from "./useConversationFind";
import { useFindIntent } from "./useFindIntent";

const text = (id: string): ConversationItem => ({ id, kind: "text", text: id });
const lookBack = vi.fn<(sought: Sought) => Promise<LookedBack | null>>();
const did: string[] = [];
const say = (name: string) => (arg?: unknown) => void did.push(arg === undefined ? name : `${name} ${JSON.stringify(arg)}`);
const find = { show: say("show"), search: say("search"), aim: say("aim") } as unknown as ConversationFind;
let root: Root;

function Chat({ loaded, items }: { loaded: boolean; items: string[] }) {
  const list = { items: items.map(text), more: true, loaded, error: null } as never;
  useFindIntent(find, "s1", true, say("focus"), { list, loadingEarlier: false, lookBack }, say("goFar"));
  return null;
}

const draw = (loaded: boolean, items: string[] = []) =>
  act(async () => root.render(<Chat loaded={loaded} items={items} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  lookBack.mockReset();
  did.length = 0;
  root = createRoot(document.createElement("div"));
});

afterEach(() => act(() => root.unmount()));

const finds = (id: string | undefined, entries: number) => lookBack.mockResolvedValue({ id, entries, onward: () => [], show: say("load") as () => void });

it("opens find on the words at the entry picked, once the chat is loaded", async () => {
  findIntents.set("s1", { query: "gift card", item: "b" });
  await draw(false);
  expect(did).toEqual([]);
  await draw(true, ["a", "b"]);
  expect(did).toEqual(["show", 'search "gift card"', 'aim {"entry":"b"}', "focus"]);
  await draw(true, ["a", "b", "c"]);
  expect(did).toHaveLength(4);
  expect(lookBack).not.toHaveBeenCalled();
});

it("loads back to an entry further back than what the chat shows first", async () => {
  findIntents.set("s1", { query: "gift card", item: "a" });
  finds("a", 40);
  await draw(true, ["z"]);
  expect(lookBack.mock.calls).toEqual([[{ entry: "a" }]]);
  expect(did).toEqual(["show", 'search "gift card"', 'aim {"entry":"a"}', "focus", "load"]);
});

it("goes to one far back with find shut, which would draw everything on the way", async () => {
  findIntents.set("s1", { query: "gift card", item: "a" });
  finds("a", 3000);
  await draw(true, ["z"]);
  expect(did).toEqual(['goFar "a"', "load"]);
});

it("goes to the latest match when no line was picked", async () => {
  findIntents.set("s1", { query: "gift card" });
  await draw(true, ["z"]);
  expect(did).toEqual(["show", 'search "gift card"', 'aim "latest"', "focus"]);
});

it("goes to the latest match when the entry is gone", async () => {
  findIntents.set("s1", { query: "lamp", item: "gone" });
  finds(undefined, 40);
  await draw(true, ["z"]);
  expect(did).toEqual(["show", 'search "lamp"', 'aim "latest"', "focus"]);
});

it("finds in a chat that's on screen already, in another pane", async () => {
  await draw(true, ["a"]);
  await act(async () => findIntents.set("s1", { query: "gift card", item: "a" }));
  expect(did).toEqual(["show", 'search "gift card"', 'aim {"entry":"a"}', "focus"]);
});
