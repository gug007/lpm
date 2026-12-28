// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
        <p key={id} data-row={id} data-entry={id}>
          {text}
        </p>
      ))}
    </div>
  );
}

const draw = (entries: Record<string, string>) => act(async () => root.render(<Chat entries={entries} />));
const frame = () => act(async () => vi.advanceTimersByTimeAsync(40));
const shown = () => {
  const at = find.matches.current[find.current - find.marked.current];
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

it("goes to a piece of an answer, and to its last one's own words, for the same words asked again", async () => {
  function Pieces() {
    find = useConversationFind(scroller, null, place);
    return (
      <div ref={scroller}>
        <div data-entry="last">
          <div data-entry="first">The zebra is in the first piece.</div>
          <p>That is all, zebra.</p>
        </div>
        <p data-entry="later">The zebra again, at the end.</p>
      </div>
    );
  }
  await act(async () => root.render(<Pieces />));
  for (const [entry, at] of [["first", 0], ["last", 1], ["later", 2], ["first", 0]] as const) {
    await act(async () => {
      find.show();
      find.search("zebra");
      find.aim({ entry });
    });
    expect([entry, find.current, find.count]).toEqual([entry, at, 3]);
  }
});

it("looks through what was read in since, and goes to the entry it was aimed at", async () => {
  await draw({ a: "a long prompt", z: "the end" });
  await finding("kiwifruit");
  act(() => find.aim({ entry: "a" }));
  expect(find.count).toBe(0);
  host.querySelector("[data-entry=a]")!.append(" kiwifruit");
  act(() => {
    find.again();
    find.again();
  });
  await frame();
  expect([find.current, find.count, shown()]).toEqual([0, 1, "a"]);
});

describe("in a chat of many screens", () => {
  const ROW = 200;
  const VIEWPORT = 400;
  const prose = "e ".repeat(100);
  const chat = Object.fromEntries(
    Array.from({ length: 20 }, (_, i) => [`t${i + 1}`, i === 11 || i === 19 ? `${prose}error` : prose]),
  );
  const topOf = (node: Node) => {
    const row = (node instanceof Element ? node : node.parentElement!).closest<HTMLElement>("[data-row]")!;
    return [...scroller.current!.children].indexOf(row) * ROW - scroller.current!.scrollTop;
  };
  const rect = (top: number, height: number) => ({ top, bottom: top + height, height }) as DOMRect;

  beforeEach(async () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return this === scroller.current ? rect(0, VIEWPORT) : rect(topOf(this), ROW);
    });
    vi.spyOn(Range.prototype, "getBoundingClientRect").mockImplementation(function (this: Range) {
      return rect(topOf(this.startContainer) + 60, 20);
    });
    vi.spyOn(HTMLElement.prototype, "scrollBy").mockImplementation(function (this: HTMLElement, by) {
      this.scrollTop += (by as ScrollToOptions).top!;
    });
    await draw(chat);
    scroller.current!.scrollTop = 20 * ROW - VIEWPORT;
  });

  afterEach(() => vi.restoreAllMocks());

  const type = async (word: string) => {
    for (let n = 1; n <= word.length; n++) await finding(word.slice(0, n));
  };

  it("finds the same match typed letter by letter as in one go", async () => {
    await finding("error");
    expect([find.current, find.count, shown()]).toEqual([1, 2, "t20"]);
    await finding("");
    scroller.current!.scrollTop = 20 * ROW - VIEWPORT;
    await type("e");
    expect([find.current, find.count, shown()]).toEqual([1801, 2002, "t19"]);
    await type("error");
    expect([find.current, find.count, shown()]).toEqual([1, 2, "t20"]);
  });

  it("looks on from where the reader began, not from where a letter took them", async () => {
    scroller.current!.scrollTop = 2 * ROW;
    await draw({ ...chat, t5: "lamb", t9: "lamp" });
    await type("lam");
    expect(shown()).toBe("t5");
    await finding("lamp");
    expect(shown()).toBe("t9");
    await finding("lam");
    expect(shown()).toBe("t5");
  });

  it("looks on from where the reader has moved to since", async () => {
    await draw({ ...chat, t3: "lamb, lamp", t9: "lamb, lamp" });
    scroller.current!.scrollTop = 0;
    await finding("lam");
    expect(shown()).toBe("t3");
    scroller.current!.scrollTop = 6 * ROW;
    await finding("lamp");
    expect(shown()).toBe("t9");
  });

  it("steps through every match, past the thousandth and around", async () => {
    scroller.current!.scrollTop = 9 * ROW;
    await finding("e");
    expect([find.current, shown()]).toEqual([900, "t10"]);
    expect(find.matches.current).toHaveLength(1000);
    for (let n = 0; n < 700; n++) act(() => find.step(1));
    expect([find.current, find.count, shown()]).toEqual([1600, 2002, "t16"]);
    for (let n = 0; n < 402; n++) act(() => find.step(1));
    expect([find.current, shown()]).toEqual([0, "t1"]);
    act(() => find.step(-1));
    expect([find.current, shown()]).toEqual([2001, "t20"]);
  });
});
