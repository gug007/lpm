// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LinkContextMenu } from "./LinkContextMenu";
import { openExternal } from "./messageLinks";

const mocks = vi.hoisted(() => ({ open: vi.fn(), copy: vi.fn(async () => true) }));
vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: mocks.open }));
vi.mock("../copyToClipboard", () => ({ copyToClipboard: mocks.copy }));

const URL = "https://claude.ai/artifact/1";
const openPath = vi.fn();
const around = vi.fn();

let host: HTMLDivElement;
let root: Root;

function show(link = true) {
  act(() =>
    root.render(
      <>
        <div onContextMenu={around}>
          <p id="words">
            See{" "}
            {link && (
              <a id="web" href={URL} onClick={(e) => openExternal(e, URL)}>
                <b>the page</b>
              </a>
            )}{" "}
            for more
          </p>
          <a
            id="path"
            href="src/app.ts"
            onClick={(e) => {
              e.preventDefault();
              openPath();
            }}
          >
            app.ts
          </a>
        </div>
        <LinkContextMenu />
      </>,
    ),
  );
}

function rightClick(selector: string): MouseEvent {
  const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
  act(() => void document.querySelector(selector)!.dispatchEvent(event));
  return event;
}

function select(selector: string) {
  const range = document.createRange();
  range.selectNodeContents(document.querySelector(selector)!);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
}

const items = () => [...document.querySelectorAll<HTMLElement>("[data-context-menu] button")];
const labels = () => items().map((item) => item.textContent);
const pick = (label: string) => act(() => items().find((item) => item.textContent === label)!.click());

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  show();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  window.getSelection()?.removeAllRanges();
});

it("opens a link in the browser in place of the engine's menu and the one around it", () => {
  expect(rightClick("#web b").defaultPrevented).toBe(true);
  expect(around).not.toHaveBeenCalled();
  expect(labels()).toEqual(["Open link", "Copy link"]);
  pick("Open link");
  expect(mocks.open).toHaveBeenCalledExactlyOnceWith(URL);
  expect(items()).toEqual([]);
});

it("copies a link's address", () => {
  rightClick("#web");
  pick("Copy link");
  expect(mocks.copy).toHaveBeenCalledExactlyOnceWith(URL);
  expect(mocks.open).not.toHaveBeenCalled();
});

it("opens a file's link as a click on it does", () => {
  rightClick("#path");
  expect(labels()).toEqual(["Open", "Copy path"]);
  pick("Open");
  expect(openPath).toHaveBeenCalledOnce();
  expect(mocks.open).not.toHaveBeenCalled();
});

it("still opens a link that went away under its menu", () => {
  rightClick("#web");
  show(false);
  pick("Open link");
  expect(mocks.open).toHaveBeenCalledExactlyOnceWith(URL);
});

it("offers to copy a selection the link is part of, but not the link's own words", () => {
  select("#web");
  rightClick("#web");
  expect(labels()).toEqual(["Open link", "Copy link"]);
  select("#words");
  rightClick("#web");
  pick("Copy selected text");
  expect(mocks.copy).toHaveBeenCalledExactlyOnceWith("See the page for more");
});

it("leaves everything else its own menu", () => {
  expect(rightClick("#words").defaultPrevented).toBe(false);
  expect(around).toHaveBeenCalledOnce();
  expect(items()).toEqual([]);
});
