// @vitest-environment happy-dom
import type { Terminal } from "@xterm/xterm";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ copy: vi.fn(async () => true), open: vi.fn(async () => {}), browser: vi.fn() }));
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: h.browser }));
vi.mock("../../copyToClipboard", () => ({ copyToClipboard: h.copy }));
vi.mock("./pathLinkProvider", () => ({ openPrinted: h.open, printedFile: async () => "/p/shop/src/a.ts" }));

import { ConsoleContextMenu } from "./ConsoleContextMenu";
import { openTerminalLink } from "../terminal-utils";
import { HoveredLink, type OutputLink, type PageOpeners } from "./terminalLinks";

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  h.copy.mockClear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const term = { hasSelection: () => false } as unknown as Terminal;
const url = "http://localhost:3000/emails/receipt?id=1042";
const rows = () => [...document.querySelectorAll("button")].map((b) => b.textContent ?? "");
const click = (label: string) =>
  act(async () => [...document.querySelectorAll("button")].find((b) => b.textContent === label)!.click());

function show(link: OutputLink | null, pages: PageOpeners = { inLpm: vi.fn(), outside: vi.fn() }) {
  act(() =>
    root.render(
      <ConsoleContextMenu
        x={0}
        y={0}
        term={term}
        serialize={null}
        canPaste={false}
        link={link && { link, cwd: "/p/shop", sshRoot: "", pages }}
        onClear={vi.fn()}
        onClose={vi.fn()}
      />,
    ),
  );
  return pages;
}

it("starts with where a web address can open, and its whole text to copy", async () => {
  const pages = show({ kind: "web", url });
  expect(rows().slice(0, 4)).toEqual(["Open in lpm", "Open in your default browser", "Copy link", expect.stringMatching(/^Copy/)]);
  await click("Open in lpm");
  expect(pages.inLpm).toHaveBeenCalledWith(url);
  await click("Open in your default browser");
  expect(pages.outside).toHaveBeenCalledWith(url);
  await click("Copy link");
  expect(h.copy).toHaveBeenCalledWith(url);
});

it("offers only the default browser where lpm shows no pages", () => {
  show({ kind: "web", url }, { outside: vi.fn() });
  expect(rows().slice(0, 2)).toEqual(["Open in your default browser", "Copy link"]);
});

it("opens a file path, or copies where the file is", async () => {
  const path = { raw: "src/a.ts", line: 3, col: 0 };
  show({ kind: "path", path });
  expect(rows().slice(0, 2)).toEqual(["Open", "Copy path"]);
  await click("Open");
  expect(h.open).toHaveBeenCalledWith(path, "/p/shop", "");
  await click("Copy path");
  expect(h.copy).toHaveBeenCalledWith("/p/shop/src/a.ts");
});

it("is the same as ever away from a link", () => {
  show(null);
  expect(rows()[0]).toMatch(/^Copy/);
  expect(rows()).not.toContain("Copy link");
});

it("knows the link under the pointer until the pointer leaves it", () => {
  const hovered = new HoveredLink();
  const event = {} as MouseEvent;
  hovered.web.hover!(event, url, {} as never);
  expect(hovered.current).toEqual({ kind: "web", url });
  hovered.web.leave!(event, url);
  expect(hovered.current).toBeNull();
  hovered.marked.hover!(event, "file:///etc/hosts", {} as never);
  expect(hovered.current).toBeNull();
});

it("doesn't follow a link its menu was asked for on", () => {
  openTerminalLink(new MouseEvent("mouseup", { button: 2 }), url);
  expect(h.browser).not.toHaveBeenCalled();
  openTerminalLink(new MouseEvent("mouseup", { button: 0 }), url);
  expect(h.browser).toHaveBeenCalledWith(url);
});

it("offers the last command's output above the whole console, and only where there is one", () => {
  show(null);
  expect(rows()).not.toContainEqual(expect.stringContaining("Copy last output"));
  act(() =>
    root.render(
      <ConsoleContextMenu
        x={0}
        y={0}
        term={term}
        serialize={null}
        canPaste={false}
        lastCommand="git status"
        onClear={vi.fn()}
        onClose={vi.fn()}
      />,
    ),
  );
  expect(rows().slice(-3)).toEqual(["Copy last outputgit status", "Copy console", "Save as..."]);
  expect([...document.querySelectorAll("button")].at(-3)!.title).toBe("git status");
});
