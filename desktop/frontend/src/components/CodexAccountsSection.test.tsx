// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ remove: vi.fn(() => Promise.resolve()), login: vi.fn(() => Promise.resolve("t1")) }));

vi.mock("../../bridge/commands", () => ({
  AgentLimits: () => Promise.resolve({}),
  CodexAccounts: () => Promise.reject(new Error("not read here")),
  RemoveCodexAccount: calls.remove,
  StartCodexLogin: calls.login,
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./AccountLoginModal", () => ({
  AccountLoginModal: ({ account }: { account: { label: string } }) => <div>signing in {account.label}</div>,
}));

import type { MachineCodexAccounts } from "../peer/hostCodex";
import { LOCAL_MACHINE } from "../settingsMachine";
import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";
import { CodexAccountsSection } from "./CodexAccountsSection";
import { SettingsTargetContext, type SettingsTarget } from "./settings/settingsTarget";

const machine: MachineCodexAccounts = {
  accounts: [
    { id: "work", label: "Work" },
    { id: "out", label: "Old" },
  ],
  statuses: {
    default: { signedIn: true, email: "me@example.com", plan: "Plus" },
    work: { signedIn: true, email: "me@example.com", plan: "Plus", sameAs: "default" },
    out: { signedIn: false, email: "", plan: "" },
  },
  usage: { work: ["Api", "Web"] },
  profileHome: true,
};

let host: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  calls.remove.mockClear();
  useAppStore.setState({
    projects: [{ name: "api", codexAccount: "work" }, { name: "web", codexAccount: "work" }, { name: "docs" }] as ProjectInfo[],
  });
  const target = { machine: LOCAL_MACHINE, settings: {}, update: vi.fn() } as unknown as SettingsTarget;
  await act(async () =>
    root.render(
      <SettingsTargetContext.Provider value={target}>
        <CodexAccountsSection host={null} machine={machine} />
      </SettingsTargetContext.Provider>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function button(name: string): HTMLButtonElement {
  const match = [...document.querySelectorAll("button")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === name,
  );
  if (!match) throw new Error(`no button ${name}`);
  return match;
}

it("says who each account is, what uses it, and which are the same login", () => {
  const text = host.textContent ?? "";
  expect(text).toContain("me@example.com");
  expect(text).toContain("2 projects");
  expect(text).toContain("same login as Main login");
  expect(text).toContain("same ChatGPT account");
  expect(text).toContain("Not signed in");
  expect(text).toContain("CODEX_HOME");
});

it("signs in to an empty account straight away", async () => {
  await act(async () => button("Sign in").click());
  expect(document.body.textContent).toContain("signing in Old");
});

it("warns that signing in again signs the account out first", async () => {
  await act(async () => button("More for Work").click());
  await act(async () => button("Sign in again").click());
  expect(document.body.textContent).toContain("it stays signed out");
  expect(document.body.textContent).not.toContain("signing in Work");
  await act(async () => button("Sign in again").click());
  expect(document.body.textContent).toContain("signing in Work");
});
