// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useConversationFind, type ConversationFind } from "./useConversationFind";

const place = { hold: () => {}, letGo: () => {}, moved: () => {} };
const scroller = { current: null as HTMLDivElement | null };
let host: HTMLDivElement;
let root: Root;
let find: ConversationFind;

function Chat({ entries }: { entries: Record<string, string> }) {
  find = useConversationFind(scroller, entries, place);
  return (
    <div ref={scroller}>
      {Object.entries(entries).map(([id, text]) => (
        <p key={id} data-entry={id}>
          {text}
        </p>
      ))}
    </div>
  );
}

const draw = (entries: Record<string, string>) => act(async () => root.render(<Chat entries={entries} />));
const frame = () => act(async () => vi.advanceTimersByTimeAsync(40));
const shown = () => {
  const at = find.matches.current[find.current];
  return at?.startContainer.parentElement?.dataset.entry;
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

async function finding(query: string) {
  await act(async () => {
    find.show();
    find.search(query);
  });
}

it("stays on its match as entries go in above it and below", async () => {
  await draw({ m: "a lamp", n: "a lamp" });
  await finding("lamp");
  act(() => find.step(1));
  expect(shown()).toBe("n");
  await draw({ a: "a lamp, a lamp", m: "a lamp", n: "a lamp", z: "a lamp" });
  await frame();
  expect([find.current, find.count, shown()]).toEqual([3, 5, "n"]);
});

it("goes to the match before the one shown once it's loaded above", async () => {
  await draw({ m: "a lamp", n: "a lamp" });
  await finding("lamp");
  act(() => find.aim("above"));
  await draw({ a: "a lamp", b: "a lamp", m: "a lamp", n: "a lamp" });
  await frame();
  expect(shown()).toBe("b");
  await draw({ "0": "a lamp", a: "a lamp", b: "a lamp", m: "a lamp", n: "a lamp" });
  await frame();
  expect(shown()).toBe("b");
});

it("goes to the entry it's aimed at, once it's drawn, unless other words are typed", async () => {
  await draw({ m: "a lamp" });
  await finding("lamp");
  act(() => find.aim({ entry: "b" }));
  await draw({ a: "a lamp", b: "a lamp and a lamp", m: "a lamp" });
  await frame();
  expect([find.current, shown()]).toEqual([1, "b"]);
  act(() => find.aim({ entry: "a" }));
  await finding("a la");
  expect(shown()).not.toBe(undefined);
  const at = shown();
  await draw({ a: "a lamp", b: "a lamp and a lamp", m: "a lamp", n: "x" });
  await frame();
  expect(shown()).toBe(at);
});

it("goes to the latest match when a chat opens on words", async () => {
  await draw({ a: "a lamp", b: "nothing", c: "a lamp", d: "two lamps, a lamp" });
  await act(async () => {
    find.show();
    find.search("lamp");
    find.aim("latest");
  });
  expect([find.current, find.count, shown()]).toEqual([3, 4, "d"]);
});
