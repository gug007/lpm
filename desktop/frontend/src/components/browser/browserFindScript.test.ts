// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import source from "../../../src-tauri/src/browser_find.js?raw";

type Answer = [at: number, count: number, more?: boolean];

const find = (query: string, step = 0, stay = false) =>
  JSON.parse((0, eval)(`${source.trimEnd()}("__find", ${JSON.stringify(query)}, ${step}, ${stay})`) as string) as Answer;

class Marks extends Set<Range> {
  constructor(...ranges: Range[]) {
    super(ranges);
  }
}
const highlights = new Map<string, Marks>();
const marked = (name: string) => [...(highlights.get(name) ?? [])].map((range) => range.toString().replace(/\s+/g, " "));

beforeEach(() => {
  vi.stubGlobal("Highlight", Marks);
  vi.stubGlobal("CSS", { highlights });
  vi.spyOn(Range.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
  vi.spyOn(Range.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 10, 20, 10));
  Element.prototype.checkVisibility = function () {
    return !this.closest("[hidden]");
  };
  document.body.innerHTML = `
    <p>Sub<b style="display: inline">total</b> $44</p>
    <p hidden>total nobody sees</p>
    <script type="text/plain">total</script>
    <p>Total</p>
    <p>one</p><p>two</p>`;
});

afterEach(() => {
  find("");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("finding text on a browser tab's page", () => {
  it("marks what's in view of the reader, the one it's on apart", () => {
    expect(find("total")).toEqual([1, 2, false]);
    expect(marked("lpm-find-on")).toEqual(["total"]);
    expect(marked("lpm-find")).toEqual(["Total"]);
  });

  it("leaves the page where it is when only counting again", () => {
    const scroll = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    vi.spyOn(Range.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 9000, 20, 10));
    expect(find("total", 0, true)).toEqual([1, 2, false]);
    expect(scroll).not.toHaveBeenCalled();
    find("total");
    expect(scroll).toHaveBeenCalled();
  });

  it("steps round, either way", () => {
    find("total");
    expect(find("total", 1)[0]).toBe(2);
    expect(find("total", 1)[0]).toBe(1);
    expect(find("total", -1)[0]).toBe(2);
    expect(marked("lpm-find-on")).toEqual(["Total"]);
  });

  it("reads through tags in a line, but not from one line into the next", () => {
    expect(find("subtotal")).toEqual([1, 1, false]);
    expect(marked("lpm-find-on")).toEqual(["Subtotal"]);
    expect(find("one two")).toEqual([0, 0]);
    expect(find("$44")[1]).toBe(1);
  });

  it("goes on from the page as it is now", () => {
    find("total");
    find("total", 1);
    document.querySelector("p")!.remove();
    expect(find("total")).toEqual([1, 1, false]);
  });

  it("takes every mark away with an empty query", () => {
    find("total");
    find("");
    expect(highlights.size).toBe(0);
    expect(document.adoptedStyleSheets).toHaveLength(0);
  });
});
