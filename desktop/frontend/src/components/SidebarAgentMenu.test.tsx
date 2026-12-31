// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label: "main", onFocusChanged: async () => () => {}, listen: async () => () => {} }),
}));
vi.mock("./terminal/TabContinueOnSubmenu", () => ({ TabContinueOnSubmenu: () => null }));
vi.mock("./terminal/TabMoveToSubmenu", () => ({ TabMoveToSubmenu: () => null }));

import type { SidebarAgentRow } from "../sidebarAgents";
import { SidebarAgentMenu } from "./SidebarAgentMenu";

const agent: SidebarAgentRow = {
  key: "claude_code_a",
  keys: ["claude_code_a"],
  state: "done",
  title: "Fix login",
  provider: "Claude Code",
  terminalId: "web-1",
  since: null,
  shared: [],
  holdsError: false,
};

let root: Root;
const onAction = vi.fn();
const show = (read?: "offered" | "reading") =>
  act(() =>
    root.render(
      <SidebarAgentMenu x={0} y={0} projectName="web" agent={agent} onOpen={() => {}} onAction={onAction} read={read} onClose={() => {}} />,
    ),
  );
const labels = () => [...document.querySelectorAll("button")].map((b) => b.textContent ?? "");
const item = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label);

beforeEach(() => {
  onAction.mockClear();
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
});

it("reads the last answer from beside Copy, and stops it while it's read", () => {
  show("offered");
  expect(labels().indexOf("Read last answer")).toBe(labels().indexOf("Copy last answer") + 1);
  act(() => item("Read last answer")!.click());
  expect(onAction).toHaveBeenCalledWith("readAnswer");

  show("reading");
  expect(item("Read last answer")).toBeUndefined();
  expect(item("Stop reading")).toBeDefined();
});

it("doesn't offer it where there's nothing to read", () => {
  show();
  expect(labels().some((label) => /read/i.test(label) && label !== "Mark as unread")).toBe(false);
});
