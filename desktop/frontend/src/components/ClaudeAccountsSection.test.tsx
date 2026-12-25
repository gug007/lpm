// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../bridge/commands", () => ({ AgentLimits: () => Promise.resolve({}) }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { LOCAL_MACHINE } from "../settingsMachine";
import { ClaudeAccountsSection } from "./ClaudeAccountsSection";
import { SettingsTargetContext, type SettingsTarget } from "./settings/settingsTarget";
import type { ClaudeAccountsSource } from "./settings/useClaudeAccountsSource";

const source = {
  host: "abcdef12",
  accounts: ["side", "work", "copy", "out"].map((id) => ({ id, label: id })),
  statuses: {
    default: { signedIn: true, email: "ada@example.com" },
    side: { signedIn: true, email: "grace@example.com" },
    work: { signedIn: true, email: "work@example.com" },
    copy: { signedIn: true, email: "work@example.com", sameAs: "work" },
    out: { signedIn: false, email: "" },
  },
  usage: {},
  pool: null,
  dismissed: {},
  refresh: () => Promise.resolve(),
} as unknown as ClaudeAccountsSource;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function signIns(over: Partial<ClaudeAccountsSource>): Promise<string[]> {
  const target = { machine: LOCAL_MACHINE, settings: {}, update: vi.fn() } as unknown as SettingsTarget;
  await act(async () =>
    root.render(
      <SettingsTargetContext.Provider value={target}>
        <ClaudeAccountsSection source={{ ...source, ...over }} />
      </SettingsTargetContext.Provider>,
    ),
  );
  return [...document.querySelectorAll("button")]
    .map((b) => b.getAttribute("aria-label") ?? b.textContent?.trim() ?? "")
    .filter((label) => label.startsWith("Sign in"));
}

it("offers a new sign-in on every account", async () => {
  expect(await signIns({ replacesLogins: true })).toEqual([
    "Sign in again to Main login",
    "Sign in again to side",
    "Sign in again to work",
    "Sign in again to copy",
    "Sign in",
  ]);
});

it("leaves out the ones a computer on an older lpm couldn't confirm", async () => {
  expect(await signIns({})).toEqual(["Sign in again to work", "Sign in again to copy", "Sign in"]);
});

it("says where the projects of a removed account go", async () => {
  await signIns({ usage: { work: ["shop", "docs"] } });
  const click = (label: string) =>
    act(async () =>
      [...document.querySelectorAll("button")]
        .find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label)!
        .click(),
    );
  await click("More for work");
  await click("Remove…");
  expect(document.body.textContent).toContain(
    "the Claude conversations on it will be deleted from that computer. They can't be brought back.",
  );
  expect(document.body.textContent).toContain("Used by shop, docs.");
  expect(document.body.textContent).toContain("Projects that always use it will use your main Claude login instead.");
});

it("has the Add… row the settings search opens, also before any account is added", async () => {
  await signIns({ accounts: [] });
  const row = document.querySelector('[data-settings-row="ai.addClaudeAccount"]');
  expect(row?.querySelector("button")?.textContent).toBe("Add…");
});
