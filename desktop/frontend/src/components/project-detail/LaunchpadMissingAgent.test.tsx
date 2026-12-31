// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionInfo } from "../../types";

const mocks = vi.hoisted(() => ({ check: vi.fn() }));

vi.mock("../../../bridge/runtime", () => ({
  EventsOn: vi.fn(() => () => {}),
  OnFileDrop: vi.fn(),
  OnFileDropOff: vi.fn(),
}));
vi.mock("../../../bridge/commands", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ListAgentSessions: vi.fn(async () => ({ sessions: [], hasMore: false })),
  CheckAICLIs: mocks.check,
}));

import { loadLaunchpadAction } from "../../launchpadAgentActions";
import { useAppStore } from "../../store/app";
import { useMissingAgents } from "../../store/missingAgents";
import { EmptyTerminalState } from "./EmptyTerminalState";

const INSTALL = "curl -fsSL https://chatgpt.com/codex/install.sh | sh";
let container: HTMLDivElement;
let root: Root;
const onRunCommand = vi.fn();
const onOpenAgent = vi.fn();

const button = (name: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(name));
const pick = (name: string) =>
  act(async () =>
    [...container.querySelectorAll<HTMLElement>('[role="radio"]')].find((t) => t.textContent?.endsWith(name))!.click(),
  );
const show = (actions: ActionInfo[] = []) =>
  act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <EmptyTerminalState
          projectName="shop"
          projectLabel="shop"
          projectRoot="/tmp/shop"
          fontSize={13}
          actions={actions}
          sessionHistory={[]}
          hiddenSessions={new Set()}
          onNewTerminal={() => {}}
          onRunCommand={onRunCommand}
          onOpenAgent={onOpenAgent}
          onRunAction={() => {}}
          onResumeRow={() => {}}
          onOpenLayout={() => {}}
          newTabAsked={false}
          onNewTabHandled={() => {}}
        />
      </QueryClientProvider>,
    ),
  );

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
  useMissingAgents.setState({ byMachine: {} });
  mocks.check.mockResolvedValue({ claude: true, codex: false, missing: [{ agent: "codex", install: INSTALL }] });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("an agent that isn't installed", () => {
  it("says so before anything runs, and leaves the others alone", async () => {
    await show();
    await pick("Claude");
    expect(container.textContent).not.toContain("isn't installed");
    expect(button("Start Claude")!.disabled).toBe(false);
    await pick("Codex");
    expect(container.textContent).toMatch(/Codex isn't installed on this (Mac|computer)/);
    expect(container.textContent).toContain(INSTALL);
    expect(button("Start Codex")!.disabled).toBe(true);
    expect(onOpenAgent).not.toHaveBeenCalled();
  });

  it("runs the install in a tab, keeps the pick, and turns Start on once it's there", async () => {
    await show();
    await pick("Codex");
    await act(async () => button("Install")!.click());
    expect(onRunCommand).toHaveBeenCalledWith(INSTALL);
    expect(loadLaunchpadAction()).toBe("codex");

    mocks.check.mockResolvedValue({ claude: true, codex: true, missing: [] });
    await act(async () => void window.dispatchEvent(new Event("focus")));
    expect(container.textContent).not.toContain("isn't installed");
    expect(button("Start Codex")!.disabled).toBe(false);
  });

  it("has no Install where its installer couldn't run", async () => {
    mocks.check.mockResolvedValue({ missing: [{ agent: "gemini", install: null }] });
    await show();
    await pick("Gemini");
    expect(container.textContent).toContain("takes Node.js");
    expect(button("Install")).toBeUndefined();
    expect(button("Start Gemini")!.disabled).toBe(true);
  });

  it("says nothing for a computer that can't tell, or a project on a server", async () => {
    mocks.check.mockResolvedValueOnce({ claude: true, codex: false });
    await show();
    await pick("Codex");
    expect(button("Start Codex")!.disabled).toBe(false);
    act(() => root.unmount());
    root = createRoot(container);
    useAppStore.setState({ projects: [{ name: "shop", isRemote: true }] as never });
    useMissingAgents.setState({ byMachine: { "": [{ agent: "codex", install: INSTALL }] } });
    await show();
    await pick("Codex");
    expect(button("Start Codex")!.disabled).toBe(false);
    useAppStore.setState({ projects: [] });
  });
});
