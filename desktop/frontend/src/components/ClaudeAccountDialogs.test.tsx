// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ setPool: vi.fn() }));
vi.mock("../../bridge/commands", () => ({
  AgentLimits: () => Promise.resolve({}),
  SetClaudePool: mocks.setPool,
  StopTerminal: () => Promise.resolve(),
  StartClaudeLogin: () => new Promise(() => {}),
  ClaudeAccountsStatus: () => Promise.resolve({ statuses: [] }),
  ClaudeAccountUsage: () => Promise.resolve({ usage: {} }),
  ClaudePoolState: () => Promise.resolve(useClaudePoolStore.getState().pool),
}));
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
  act(() => useClaudePoolStore.getState().openListDialog(["web"]));
  expect(document.body.textContent).toContain("Claude accounts for web");
  const ticked = (name: string) => document.querySelector<HTMLInputElement>(`input[aria-label="Use ${name}"]`)!.checked;
  expect(ticked("Work")).toBe(true);
  expect(ticked("Main login")).toBe(false);
  act(() => useClaudePoolStore.getState().closeListDialog());
  expect(document.body.textContent).toBe("");
});

it("starts from the list several projects share, and from none when they differ", () => {
  const web = { name: "web", claudeAccounts: ["work"] } as ProjectInfo;
  const copy = { name: "web-2", parentName: "web" } as ProjectInfo;
  useAppStore.setState({ projects: [web, copy, { ...web, name: "api" }, { name: "docs" } as ProjectInfo] });
  act(() => root.render(<ClaudeAccountDialogs />));
  const work = () => document.querySelector<HTMLInputElement>('input[aria-label="Use Work"]')!;
  act(() => useClaudePoolStore.getState().openListDialog(["web", "api"]));
  expect(document.body.textContent).toContain("Claude accounts for 2 projects");
  expect(work().checked).toBe(true);
  act(() => useClaudePoolStore.getState().openListDialog(["web", "web-2"]));
  expect(work().checked).toBe(true);
  act(() => useClaudePoolStore.getState().openListDialog(["web", "docs"]));
  expect(work().checked).toBe(false);
  act(() => useClaudePoolStore.getState().closeListDialog());
});

const box = (name: string) => document.querySelector<HTMLInputElement>(`input[aria-label="Use ${name}"]`)!;
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label)!;
const click = (el: HTMLElement) => act(async () => el.click());

async function choose() {
  useAppStore.setState({ projects: [{ name: "web", claudeAccounts: ["default"] } as ProjectInfo] });
  useAccountsStore.setState({ accounts: ["work", "out"].map((id) => ({ id, label: id })), statuses: {} });
  useClaudePoolStore.setState((s) => ({
    pool: { ...s.pool!, enabled: false, main: ["default"], accounts: [...s.pool!.accounts, { id: "out", signedIn: false }] } as ClaudePool,
  }));
  act(() => root.render(<ClaudeAccountDialogs />));
  act(() => useClaudePoolStore.getState().openListDialog(["web"]));
}

it("allows an organization's account from its row, and ticks it once the person confirms", async () => {
  mocks.setPool.mockImplementation(async (patch) => ({ ...useClaudePoolStore.getState().pool, allowed: patch.allowed }));
  await choose();
  expect(box("work").disabled).toBe(true);
  expect(document.body.textContent).toContain("Can be billed to its organization");
  await click(button("Allow work"));
  expect(box("work").checked).toBe(false);
  expect(button("Add").disabled).toBe(true);
  await click(document.querySelector<HTMLInputElement>("label input[type=checkbox]")!);
  await click(button("Add"));
  expect(mocks.setPool).toHaveBeenCalledWith({ allowed: ["work"], consent: true, confirm: ["work"] });
  expect([box("Main login").checked, box("work").checked]).toEqual([true, true]);
  act(() => useClaudePoolStore.getState().closeListDialog());
});

it("comes back from a cancelled sign-in with the same accounts ticked", async () => {
  await choose();
  await click(button("Sign in to out"));
  expect(document.body.textContent).toContain("Sign in — out");
  await click([...document.querySelectorAll("button")].filter((b) => b.textContent === "Cancel").at(-1)!);
  expect(document.body.textContent).not.toContain("Sign in — out");
  expect(box("Main login").checked).toBe(true);
  expect(box("out").disabled).toBe(true);
  act(() => useClaudePoolStore.getState().closeListDialog());
});
