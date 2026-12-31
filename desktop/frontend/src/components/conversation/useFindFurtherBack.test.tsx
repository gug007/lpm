// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { LookedBack, Sought } from "../../conversation/useConversationFeed";
import type { ConversationItem } from "../../conversation/types";
import type { ConversationFind } from "./useConversationFind";
import { TYPED_MS, useFindFurtherBack, type FurtherBack } from "./useFindFurtherBack";

const text = (id: string): ConversationItem => ({ id, kind: "text", text: id });
const lookBack = vi.fn<(sought: Sought, wanted?: () => boolean) => Promise<LookedBack | null>>();
const goFar = vi.fn();
const close = vi.fn();
const step = vi.fn();
const aim = vi.fn();
let root: Root;
let back: FurtherBack;

interface Shown {
  query?: string;
  count?: number;
  current?: number;
  first?: string;
  more?: boolean;
  on?: boolean;
}

function Chat({ query = "lamp", count = 0, current = -1, first = "z", more = true, on = true }: Shown) {
  const find = { open: true, query, searching: query !== "", count, current, close, step, aim } as unknown as ConversationFind;
  back = useFindFurtherBack(find, { list: { items: [text(first)], more, loaded: true, error: null } as never, lookBack }, on, goFar);
  return null;
}

const draw = (shown: Shown = {}) => act(async () => root.render(<Chat {...shown} />));
const wait = (ms = TYPED_MS) => act(async () => vi.advanceTimersByTimeAsync(ms));
const show = vi.fn();
const onward = () => [];
const finds = (id: string | undefined, entries = 40) => lookBack.mockResolvedValue({ id, entries, onward, show });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  vi.resetAllMocks();
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

it("looks further back by itself once typing stops, and shows what it found", async () => {
  finds("a");
  await draw({ query: "la" });
  expect(back.note).toBe("Looking further back…");
  await wait(TYPED_MS - 100);
  await draw({ query: "lamp" });
  await wait(TYPED_MS - 100);
  expect(lookBack).not.toHaveBeenCalled();
  await wait(100);
  expect(lookBack).toHaveBeenCalledTimes(1);
  expect(lookBack.mock.calls[0][0]).toEqual({ words: "lamp" });
  expect(aim).toHaveBeenCalledWith({ entry: "a" });
  expect(show).toHaveBeenCalledTimes(1);
  await draw({ first: "a", count: 1, current: 0 });
  await wait(100);
  expect(back).toMatchObject({ note: null, looking: false });
  expect(lookBack).toHaveBeenCalledTimes(1);
});

it("says there's no match only after the start of the chat was reached", async () => {
  finds(undefined);
  await draw();
  await wait();
  expect(back.note).toBeNull();
  expect(show).not.toHaveBeenCalled();
  await draw({ query: "lampshade" });
  expect(back.note).toBeNull();
  await wait();
  expect(lookBack).toHaveBeenCalledTimes(1);
  await draw({ query: "lam" });
  expect(back.note).toBe("Looking further back…");
  await wait();
  expect(lookBack).toHaveBeenCalledTimes(2);
  await draw({ query: "other", more: false });
  expect(back.note).toBeNull();
});

it("stops for words typed since, and once find is on the other chats", async () => {
  let found = (_: LookedBack) => {};
  lookBack.mockImplementation(() => new Promise((done) => (found = done)));
  await draw();
  await wait();
  const wanted = lookBack.mock.calls[0][1]!;
  expect(wanted()).toBe(true);
  await draw({ query: "lampshade" });
  expect(wanted()).toBe(false);
  await act(async () => found({ id: "a", entries: 40, onward, show }));
  expect(show).not.toHaveBeenCalled();
  await wait();
  const again = lookBack.mock.calls[1][1]!;
  await draw({ query: "lampshade", on: false });
  expect(again()).toBe(false);
});

it("goes on from the first match loaded on Previous, to the one before it", async () => {
  finds("a");
  await draw({ count: 3, current: 1 });
  back.previous();
  expect(step.mock.calls).toEqual([[-1]]);
  await draw({ count: 3, current: 0 });
  await act(async () => back.previous());
  expect(lookBack).toHaveBeenCalledTimes(1);
  expect(aim).toHaveBeenCalledWith("above");
  expect(show).toHaveBeenCalledTimes(1);
  await draw({ first: "a", count: 4, current: 0 });
  finds(undefined);
  await wait(100);
  expect(lookBack).toHaveBeenCalledTimes(2);
  expect(step.mock.calls).toEqual([[-1], [-1]]);
});

it("starts over from the chat's new start when entries went in above meanwhile", async () => {
  let found = (_: LookedBack) => {};
  lookBack.mockImplementationOnce(() => new Promise((done) => (found = done)));
  await draw();
  await wait();
  await draw({ first: "m" });
  finds("a");
  await act(async () => found({ id: "a", entries: 40, onward, show: () => {} }));
  expect(lookBack).toHaveBeenCalledTimes(2);
  expect(show).toHaveBeenCalledTimes(1);
  await draw({ first: "a", count: 1, current: 0 });
  await wait(100);
  expect(back.looking).toBe(false);
});

it("goes to a match far back with find shut", async () => {
  finds("a", 3000);
  await draw();
  await wait();
  expect(close).toHaveBeenCalled();
  expect(goFar).toHaveBeenCalledWith("a");
  expect(show).toHaveBeenCalled();
});

it("doesn't ask again and again for a chat that can't be read", async () => {
  lookBack.mockResolvedValue(null);
  await draw();
  await wait();
  expect(back).toMatchObject({ note: "Couldn't look further back", looking: false });
  await wait(5000);
  expect(lookBack).toHaveBeenCalledTimes(1);
});
