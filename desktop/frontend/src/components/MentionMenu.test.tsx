// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: vi.fn(),
  EventsOn: () => () => {},
  EventsEmit: vi.fn(),
}));

import { MentionMenu } from "./MentionMenu";
import { useAppStore } from "../store/app";
import { STATUS_RUNNING, STATUS_WAITING, type ProjectInfo, type StatusEntry } from "../types";
import type { MentionItem } from "../mentions";

let host: HTMLDivElement;
let root: Root;

const agent = (terminalId: string, label: string): MentionItem => ({
  kind: "agent",
  label,
  insert: label,
  detail: "Claude Code",
  terminalId,
});

const ITEMS: MentionItem[] = [
  { kind: "agent", label: "Agents", insert: "agents", detail: "2 agents ›", children: [agent("t2", "builder"), agent("t3", "reviewer")] },
];

const status = (paneID: string, value: string): StatusEntry => ({
  key: `claude_code_${paneID}`,
  value,
  priority: 0,
  timestamp: Date.now(),
  paneID,
});

const setStatuses = (entries: StatusEntry[]) =>
  useAppStore.setState({ projects: [{ name: "web", root: "/w", statusEntries: entries } as unknown as ProjectInfo] });

// Each flyout row's name, and the tone it takes.
const flyoutNames = () =>
  [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].map((row) => {
    const name = row.querySelectorAll("span")[1];
    const tone = ["sidebar-shimmer", "sidebar-waiting", "accent-blue", "text-primary"].find((t) => name.className.includes(t));
    return `${name.textContent}: ${tone}`;
  });

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  setStatuses([status("t2", STATUS_RUNNING)]);
  await act(async () =>
    root.render(
      <MentionMenu
        items={ITEMS}
        selectedIndex={0}
        anchorRect={new DOMRect(10, 500, 0, 16)}
        onSelect={() => {}}
        onHoverIndex={() => {}}
        projectName="web"
      />,
    ),
  );
  const group = document.querySelector('[role="option"]')!;
  await act(async () => group.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

it("tones each agent's name by what it is doing, and leaves one that reports nothing plain", () => {
  expect(flyoutNames()).toEqual(["builder: sidebar-shimmer", "reviewer: text-primary"]);
});

it("follows a status change without closing the open flyout", async () => {
  await act(async () => setStatuses([status("t2", STATUS_WAITING), status("t3", STATUS_RUNNING)]));
  expect(flyoutNames()).toEqual(["builder: sidebar-waiting", "reviewer: sidebar-shimmer"]);
});
