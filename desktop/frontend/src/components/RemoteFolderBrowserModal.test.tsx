// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { FolderListing } from "./FolderListModal";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("../../bridge/commands", () => ({ PeerInvoke: invoke }));

import { RemoteFolderBrowserModal } from "./RemoteFolderBrowserModal";

const DISK: Record<string, FolderListing> = {
  "": { path: "/Users/sam", parent: "/Users", dirs: ["code"] },
  "/Users/sam/code": { path: "/Users/sam/code", parent: "/Users/sam", dirs: ["blog", "storefront", "storybook"] },
  "/Users/sam/code/storefront": { path: "/Users/sam/code/storefront", parent: "/Users/sam/code", dirs: ["app"] },
  "/srv": { path: "/srv", parent: "/", dirs: ["api"] },
};
const at = (path: string) => DISK[path.replace(/^~/, "/Users/sam").replace(/\/$/, "")];

const onChoose = vi.fn();
let root: Root;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  invoke.mockImplementation(async (_slug: string, _command: string, { path }: { path: string }) => {
    const found = at(path);
    if (!found) throw `cannot open ${path}: No such file or directory (os error 2)`;
    return found;
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () =>
    root.render(<RemoteFolderBrowserModal open slug="a1b2c3d4" alias="Studio" onChoose={onChoose} onClose={() => {}} />),
  );
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.clearAllMocks();
});

const field = () => document.querySelector<HTMLInputElement>('[aria-label="Folder path"]')!;
const folders = () => [...document.querySelectorAll("[aria-busy] button")].map((b) => b.textContent).slice(1);
const choose = () => [...document.querySelectorAll("button")].find((b) => b.textContent === "Choose this folder")!;
const opened = () => invoke.mock.calls.map((call) => call[2].path);
const type = (value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), value);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
const press = (key: string) =>
  act(async () => void field().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
const paste = (text: string) =>
  act(async () => {
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.assign(event, { clipboardData: { getData: () => text } });
    field().dispatchEvent(event);
  });

it("starts in the home folder and opens a pasted path, or one from ~, at once", async () => {
  expect(field().value).toBe("/Users/sam/");
  await paste("/srv\n");
  expect(field().value).toBe("/srv/");
  await paste("~/code");
  expect(field().value).toBe("/Users/sam/code/");
  expect(folders()).toEqual(["blog", "storefront", "storybook"]);
});

it("narrows the list to what is typed; Tab completes and Return opens the first match", async () => {
  await paste("~/code");
  await type("/Users/sam/code/sto");
  expect(folders()).toEqual(["storefront", "storybook"]);
  expect(document.body.textContent).toContain("Tab to complete");
  expect(choose().disabled).toBe(true);
  await press("Tab");
  expect(field().value).toBe("/Users/sam/code/storefront/");
  await paste("~/code");
  await type("/Users/sam/code/storef");
  await press("Enter");
  expect(field().value).toBe("/Users/sam/code/storefront/");
  await act(async () => choose().click());
  expect(onChoose).toHaveBeenCalledWith("/Users/sam/code/storefront");
});

it("lists each folder as its path is typed, and hands back one typed whole", async () => {
  await type("~/code/");
  expect(field().value).toBe("/Users/sam/code/");
  await type("/Users/sam/code/blog");
  await act(async () => choose().click());
  expect(onChoose).toHaveBeenCalledWith("/Users/sam/code/blog");
});

it("says when a path isn't there and keeps the list", async () => {
  await paste("~/code");
  await paste("/srv/old");
  expect(document.querySelector('[role="alert"]')?.textContent).toBe("There is no folder /srv/old on Studio.");
  expect(folders()).toEqual(["blog", "storefront", "storybook"]);
  expect(choose().disabled).toBe(true);
  expect(opened()).toEqual(["", "~/code", "/srv/old"]);
});

it("takes the last answer while folders are asked for one after another", async () => {
  let slow: (listing: FolderListing) => void = () => {};
  invoke.mockReturnValueOnce(new Promise((resolve) => (slow = resolve)));
  await paste("/srv");
  await paste("~/code");
  await act(async () => slow(DISK["/srv"]));
  expect(field().value).toBe("/Users/sam/code/");
});
