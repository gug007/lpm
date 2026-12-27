// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../peer/projectPorts", () => ({
  projectAddress: async (_p: string, url: string) => url.replace("localhost:3000", "localhost:53000"),
}));

import { forgetBrowserStartUrl, setBrowserStartUrl } from "../../browserStartUrls";
import type { PaneNode } from "../../paneTree";
import { useBrowserUrls } from "../../store/browserUrls";
import { useOpenBrowserTab } from "./useOpenBrowserTab";

const tree = {
  kind: "leaf",
  id: "p1",
  activeTabIdx: 0,
  tabs: [{ id: "t1", kind: "terminal" }, { id: "b1", kind: "browser" }],
} as unknown as PaneNode;
const focus = vi.fn();
const add = vi.fn();
let root: Root;
let open: ReturnType<typeof useOpenBrowserTab>;

function Host() {
  open = useOpenBrowserTab("shop", { current: tree }, { current: Promise.resolve() }, focus, add);
  return null;
}

beforeEach(() => {
  focus.mockClear();
  add.mockClear();
  useBrowserUrls.setState({ urls: {} });
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Host />));
});
afterEach(() => {
  act(() => root.unmount());
  forgetBrowserStartUrl("b1");
});

describe("opening a page of a project's server", () => {
  it("goes to the tab that is on it, by the address this computer reaches", async () => {
    useBrowserUrls.setState({ urls: { b1: "http://localhost:53000/cart" } });
    await open("http://localhost:3000/");
    expect(focus).toHaveBeenCalledWith("p1", 1);
    expect(add).not.toHaveBeenCalled();
  });

  it("goes to the tab that still waits for it to answer", async () => {
    setBrowserStartUrl("b1", "http://localhost:3000/billing");
    await open("http://localhost:3000/");
    expect(focus).toHaveBeenCalledWith("p1", 1);
    expect(add).not.toHaveBeenCalled();
  });

  it("opens a new tab for another server", async () => {
    setBrowserStartUrl("b1", "http://localhost:3001/");
    await open("http://localhost:3000/", "web", "p1");
    expect(focus).not.toHaveBeenCalled();
    expect(add).toHaveBeenCalledWith("p1", "http://localhost:3000/", "web");
  });

  it("shows a page asked for by its whole address, not another one of that server", async () => {
    useBrowserUrls.setState({ urls: { b1: "http://localhost:53000/cart" } });
    await open("http://localhost:3000/emails?id=1", undefined, "p1", true);
    expect(add).toHaveBeenCalledWith("p1", "http://localhost:3000/emails?id=1", undefined);
    await open("http://localhost:3000/cart", undefined, "p1", true);
    expect(focus).toHaveBeenCalledWith("p1", 1);
  });
});
