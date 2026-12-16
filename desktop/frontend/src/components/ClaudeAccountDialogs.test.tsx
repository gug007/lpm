// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../bridge/commands", () => ({ AgentLimits: () => Promise.resolve({}) }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { useAccountsStore } from "../store/accounts";
import { useAppStore } from "../store/app";
import { useClaudePoolStore, type ClaudePool } from "../store/claudePool";
import type { ProjectInfo } from "../types";
import { ClaudeAccountDialogs } from "./ClaudeAccountDialogs";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  useAppStore.setState({ projects: [{ name: "web", claudeAccounts: ["work"] } as ProjectInfo] });
  useAccountsStore.setState({ accounts: [{ id: "work", label: "Work" }] });
  useClaudePoolStore.setState({
    pool: {
      enabled: true,
      maxMembers: 3,
      allowed: [],
      pools: [],
      accounts: [
        { id: "default", signedIn: true, plan: "max" },
        { id: "work", signedIn: true, plan: "team" },
      ],
    } as unknown as ClaudePool,
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("opens the list a project menu asks for, on the project's own accounts", () => {
  act(() => root.render(<ClaudeAccountDialogs />));
  expect(document.body.textContent).toBe("");
  act(() => useClaudePoolStore.getState().openListDialog("web"));
  expect(document.body.textContent).toContain("Claude accounts for web");
  const ticked = (name: string) => document.querySelector<HTMLInputElement>(`input[aria-label="Use ${name}"]`)!.checked;
  expect(ticked("Work")).toBe(true);
  expect(ticked("Main login")).toBe(false);
  act(() => useClaudePoolStore.getState().closeListDialog());
  expect(document.body.textContent).toBe("");
});
