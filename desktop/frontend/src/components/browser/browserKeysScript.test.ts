// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SCRIPT from "../../../src-tauri/src/browser_keys.js?raw";

const post = vi.fn();
const stops: (() => void)[] = [];

function run(mac: boolean, { zooms = true, framed = false } = {}) {
  const added: Parameters<typeof window.addEventListener>[] = [];
  const own = window.addEventListener.bind(window);
  vi.spyOn(window, "addEventListener").mockImplementation((...args) => {
    added.push(args);
    own(...args);
  });
  Object.assign(window, { webkit: { messageHandlers: { keys: { postMessage: post } } } });
  const js = SCRIPT.replace("__LPM_KEYS_SECRET__", '"s"').replace("__LPM_KEYS_CHANNEL__", '"keys"').replace("__LPM_KEYS_MAC__", String(mac))
    .replace("__LPM_KEYS_ZOOMS__", String(zooms))
    .replace("__LPM_KEYS_FRAMED__", String(framed));
  new Function(js)();
  stops.push(() => added.forEach((args) => window.removeEventListener(...args)));
}

function press(init: KeyboardEventInit, trusted = true) {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  Object.defineProperty(event, "isTrusted", { value: trusted });
  document.body.dispatchEvent(event);
  vi.runAllTimers();
  return event;
}

const acts = () => post.mock.calls.map(([body]) => JSON.parse(body as string).keys);

beforeEach(() => {
  vi.useFakeTimers();
  post.mockClear();
});
afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("shortcuts pressed on a browser tab's page", () => {
  it("are told once each, and go no further", () => {
    run(true);
    const find = press({ key: "f", metaKey: true });
    expect(find.defaultPrevented).toBe(true);
    press({ key: "=", metaKey: true });
    press({ key: "+", metaKey: true, shiftKey: true });
    press({ key: "-", metaKey: true });
    press({ key: "0", metaKey: true });
    expect(acts()).toEqual(["find", "zoomIn", "zoomIn", "zoomOut", "zoomReset"].map((act) => ({ secret: "s", act })));
  });

  it("leave zooming to the page on a mini app's", () => {
    run(true, { zooms: false });
    expect(press({ key: "=", metaKey: true }).defaultPrevented).toBe(false);
    press({ key: "f", metaKey: true });
    expect(acts()).toEqual([{ secret: "s", act: "find" }]);
  });

  it("go to the window around a page drawn in a frame", () => {
    const told = vi.spyOn(window.parent, "postMessage").mockImplementation(() => {});
    run(false, { zooms: false, framed: true });
    press({ key: "f", ctrlKey: true });
    expect(post).not.toHaveBeenCalled();
    expect(told).toHaveBeenCalledWith({ keys: { secret: "s", act: "find" } }, "*");
  });

  it("are the page's when it takes them", () => {
    run(true);
    const take = (e: Event) => e.preventDefault();
    window.addEventListener("keydown", take);
    press({ key: "f", metaKey: true });
    window.removeEventListener("keydown", take);
    expect(post).not.toHaveBeenCalled();
  });

  it("are heard when the page only keeps them to itself", () => {
    run(true);
    const keep = (e: Event) => e.stopPropagation();
    document.body.addEventListener("keydown", keep);
    press({ key: "f", metaKey: true });
    document.body.removeEventListener("keydown", keep);
    expect(acts()).toHaveLength(1);
  });

  it("aren't other keys, or ones a page made up", () => {
    run(true);
    press({ key: "f", ctrlKey: true });
    press({ key: "f", metaKey: true, shiftKey: true });
    press({ key: "f", metaKey: true, altKey: true });
    press({ key: "f" });
    press({ key: "f", metaKey: true }, false);
    expect(post).not.toHaveBeenCalled();
  });

  it("use Ctrl off a Mac, with Shift or not", () => {
    run(false);
    press({ key: "f", ctrlKey: true });
    press({ key: "F", ctrlKey: true, shiftKey: true });
    press({ key: "а", code: "KeyF", ctrlKey: true });
    press({ key: "f", metaKey: true });
    expect(acts()).toHaveLength(3);
  });
});
