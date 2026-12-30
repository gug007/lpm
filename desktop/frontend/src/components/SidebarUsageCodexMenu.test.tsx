// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  app: { selected: "api" as string | null, projects: [] as unknown[] },
  pick: vi.fn(),
  open: vi.fn(),
  reveal: vi.fn(),
}));

vi.mock("../../bridge/commands", () => ({}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../store/app", () => ({ useAppStore: (select: (state: unknown) => unknown) => select(mocks.app) }));
vi.mock("../store/codexAccountPick", () => ({ pickCodexAccount: mocks.pick }));
vi.mock("../store/claudeAccountPin", () => ({ openClaudeAccountSettings: mocks.open }));
vi.mock("./settings/revealSettingsRow", () => ({ revealSettingsRow: mocks.reveal }));

import { SidebarUsageCodexMenu } from "./SidebarUsageCodexMenu";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  mocks.app.projects = [{ name: "api" }];
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const item = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.startsWith(label))!;

function open(account: string, label: string, inUse: string | null) {
  act(() =>
    root.render(
      <SidebarUsageCodexMenu
        account={account}
        label={label}
        host={null}
        limits={{
          "codex:studio": {
            provider: "codex",
            accountId: "studio",
            fiveHour: { usedPercent: 4, resetsAt: 0 },
            weekly: { usedPercent: 21, resetsAt: 0 },
            updatedAt: Date.now(),
          },
        }}
        inUse={inUse}
        x={0}
        y={0}
        onOpenUsage={() => {}}
        onClose={() => {}}
      />,
    ),
  );
}

it("sets the project on screen, with the account's own usage above", () => {
  open("studio", "Studio", "default");
  expect(document.body.textContent).toContain("5h 4% · 7d 21% used");
  act(() => item("Switch to Studio").click());
  expect(mocks.pick).toHaveBeenCalledWith("api", "studio");
});

it("switches back to the main login, and has nothing to do for the account set", () => {
  open("default", "Main login", "studio");
  act(() => item("Switch to Main login").click());
  expect(mocks.pick).toHaveBeenCalledWith("api", "");
  mocks.app.projects = [{ name: "api", codexAccount: "studio" }];
  open("studio", "Studio", "studio");
  expect(item("Switch to Studio").disabled).toBe(true);
});

it("opens Settings at the Codex accounts", () => {
  open("studio", "Studio", "default");
  act(() => item("Codex accounts…").click());
  expect(mocks.open).toHaveBeenCalledWith(null);
  expect(mocks.reveal).toHaveBeenCalledWith("ai.codexAccounts");
});
