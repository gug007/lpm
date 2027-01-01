// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const marks = vi.hoisted(() => ({ ranges: [] as string[], current: null as Range | null }));

vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn(), EventsOn: () => () => {}, EventsEmit: () => {} }));
vi.mock("../../highlight", () => ({ ensureLang: () => Promise.resolve(false), tokenizeLines: () => Promise.resolve([]) }));
vi.mock("../../conversation/findHighlights", () => ({
  setFindHighlights: (_owner: symbol, ranges: Range[], current: Range | null) => {
    marks.ranges = ranges.map(String);
    marks.current = current;
  },
}));

import { isMac } from "../../platform";
import { FilesMarkdownPreview } from "./FilesMarkdownPreview";

const README = "# saas-app\n\nRails on the API.\n\n```bash\nbin/rails s\n```\n\n| Path | What |\n| --- | --- |\n| app/ | Rails models |\n";

let container: HTMLDivElement;
let root: Root;
const onLeaveFind = vi.fn();
const zoom = { zoom: 1, percent: 100, zoomIn: vi.fn(), zoomOut: vi.fn(), zoomReset: vi.fn(), canZoomIn: true, canZoomOut: true, surfaceRef: () => {} };

const draw = (text = README, listening = true) =>
  act(() =>
    root.render(
      <FilesMarkdownPreview
        text={text}
        path="README.md"
        zoom={zoom}
        projectRoot="/app"
        onOpenFile={vi.fn()}
        listening={listening}
        onLeaveFind={onLeaveFind}
      />,
    ),
  );
const field = () => container.querySelector<HTMLInputElement>("input[aria-label='Find in page']");
const said = () => container.querySelector("[aria-live]")?.textContent;
const press = (key: string, init: KeyboardEventInit = {}, on: EventTarget = field() ?? window) =>
  act(() => void on.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init })));
const pressFind = () => press("f", isMac ? { metaKey: true } : { ctrlKey: true, shiftKey: true, code: "KeyF" }, window);
const type = (text: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), text);
    field()!.dispatchEvent(new Event("input", { bubbles: true }));
  });
const rowOf = () => marks.current?.startContainer.parentElement?.closest("td, p, pre, code")?.textContent;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  marks.ranges = [];
  marks.current = null;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("find in a rendered page", () => {
  it("marks every match in its words, code and tables, and goes round them", () => {
    draw();
    pressFind();
    type("rails");
    expect(said()).toBe("1 of 3");
    expect(marks.ranges).toEqual(["Rails", "rails", "Rails"]);
    expect(rowOf()).toBe("Rails on the API.");
    press("Enter");
    press("Enter");
    expect([said(), rowOf()]).toEqual(["3 of 3", "Rails models"]);
    press("Enter");
    expect(said()).toBe("1 of 3");
    press("Enter", { shiftKey: true });
    expect(said()).toBe("3 of 3");
  });

  it("minds the case and patterns when told to, and has no filter", () => {
    draw();
    pressFind();
    type("rails");
    act(() => container.querySelector<HTMLButtonElement>("[title='Match case']")!.click());
    expect(said()).toBe("1 of 1");
    act(() => container.querySelector<HTMLButtonElement>("[title='Use regular expression']")!.click());
    type("rail(");
    expect(said()).toBe("Invalid pattern");
    expect(marks.ranges).toEqual([]);
    type("[Rr]ails");
    expect(said()).toBe("1 of 3");
    expect(container.querySelector("[title*='matching lines']")).toBeNull();
  });

  it("follows the page as its text changes", async () => {
    draw();
    pressFind();
    type("rails");
    draw(`${README}\nMore Rails.`);
    await act(async () => void (await new Promise((r) => setTimeout(r, 60))));
    expect(said()).toBe("1 of 4");
  });

  it("shuts on Escape, clearing its marks, and keeps the key from a dialog around it", () => {
    const outside = vi.fn();
    document.addEventListener("keydown", outside);
    draw();
    pressFind();
    type("rails");
    press("Escape");
    document.removeEventListener("keydown", outside);
    expect(field()).toBeNull();
    expect(marks.ranges).toEqual([]);
    expect(outside.mock.calls.map(([e]) => e.key)).not.toContain("Escape");
    act(() => root.render(null));
    expect(onLeaveFind).not.toHaveBeenCalled();
  });

  it("hands on what it was looking for when the page goes, and only listens in front", () => {
    draw(README, false);
    pressFind();
    expect(field()).toBeNull();
    draw();
    pressFind();
    type("rails");
    act(() => root.render(null));
    expect(onLeaveFind).toHaveBeenCalledExactlyOnceWith("README.md", {
      query: "rails",
      options: { caseSensitive: false, regex: false },
    });
    expect(marks.ranges).toEqual([]);
  });
});
