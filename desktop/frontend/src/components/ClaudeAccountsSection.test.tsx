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
import { useAppStore } from "../store/app";
import type { ClaudePool } from "../store/claudePool";
import type { ProjectInfo } from "../types";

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

async function show(over: Partial<ClaudeAccountsSource>): Promise<void> {
  const target = { machine: LOCAL_MACHINE, settings: {}, update: vi.fn() } as unknown as SettingsTarget;
  await act(async () =>
    root.render(
      <SettingsTargetContext.Provider value={target}>
        <ClaudeAccountsSection source={{ ...source, ...over }} />
      </SettingsTargetContext.Provider>,
    ),
  );
}

const named = (label: string) =>
  [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label);

// The accounts whose ⋯ menu starts with Sign in again.
async function signInAgain(): Promise<string[]> {
  const found: string[] = [];
  for (const name of ["Main login", "side", "work", "copy", "out"]) {
    if (!named(`More for ${name}`)) continue;
    await click(`More for ${name}`);
    if (document.querySelector("[data-context-menu] button")?.textContent === "Sign in again") found.push(name);
    await click(`More for ${name}`);
  }
  return found;
}

it("offers a new sign-in in every signed-in account's menu, and a button on a signed-out one", async () => {
  await show({ replacesLogins: true });
  expect(await signInAgain()).toEqual(["Main login", "side", "work", "copy"]);
  expect(buttons().filter((b) => b === "Sign in")).toHaveLength(1);
});

it("leaves out the ones a computer on an older lpm couldn't confirm", async () => {
  await show({});
  expect(await signInAgain()).toEqual(["work", "copy"]);
});

const click = (label: string) =>
  act(async () =>
    [...document.querySelectorAll("button")]
      .find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label)!
      .click(),
  );

const buttons = () => [...document.querySelectorAll("button")].map((b) => b.textContent);

function poolNamed(mainLabel?: string): ClaudePool {
  return { enabled: false, accounts: [], main: [], allowed: [], pools: [], mainLabel } as unknown as ClaudePool;
}

async function typeName(name: string) {
  const input = document.querySelector<HTMLInputElement>("input[type=text], input:not([type])")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, name);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => void input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
}

it("names the main login, keeps its tag, and can't remove it", async () => {
  const updatePool = vi.fn(() => Promise.resolve());
  await show({ pool: poolNamed(""), updatePool });
  await click("More for Main login");
  expect(buttons()).toContain("Rename");
  expect(buttons()).not.toContain("Remove…");
  await click("Rename");
  await typeName(" Personal ");
  expect(updatePool).toHaveBeenCalledWith({ mainLabel: "Personal" });

  await show({ pool: poolNamed("Personal"), updatePool });
  const row = document.querySelector('[aria-label="More for Personal"]')!.parentElement!;
  expect(row.textContent).toContain("Personal");
  expect(row.textContent).toContain("Main login");
  await click("More for Personal");
  await click("Rename");
  await typeName("");
  expect(updatePool).toHaveBeenLastCalledWith({ mainLabel: "" });
});

it("has no name to change on a computer whose lpm doesn't keep one", async () => {
  await show({ pool: poolNamed(undefined) });
  expect(document.querySelector('[aria-label="More for Main login"]')).toBeNull();
  expect(document.querySelector('[aria-label="More for work"]')).not.toBeNull();
});

it("shows how accounts take turns only while switching is on, in the order it had", async () => {
  const askConsent = vi.fn();
  const pool = (enabled: boolean) =>
    ({ ...poolNamed(""), enabled, consented: true, mode: "auto", main: ["work", "default"], maxMembers: 3 }) as ClaudePool;
  await show({ pool: pool(false), askConsent });
  expect(document.body.textContent).toContain("Turn it on to choose the order.");
  expect(document.body.textContent).not.toContain("Before switching");
  expect(document.querySelector('[aria-label^="Reorder "]')).toBeNull();
  await click("Switch accounts automatically");
  expect(askConsent).toHaveBeenCalledWith({ patch: { enabled: true } });

  await show({ pool: pool(true), askConsent });
  expect(document.body.textContent).toContain("Before switching");
  const turns = [...document.querySelectorAll('[aria-label$=" takes turns"]')].map((b) => b.getAttribute("aria-label"));
  expect(turns).toEqual(["work takes turns", "Main login takes turns", "side takes turns", "copy takes turns"]);
  expect(document.querySelectorAll('[aria-label^="Reorder "]')).toHaveLength(2);
  expect(document.querySelectorAll('[aria-label="More for work"]')).toHaveLength(1);
  expect(document.body.textContent).toContain("New sessions take turns from the top.");
});

it("opens an account's projects from its row, on the computer shown", async () => {
  useAppStore.setState({
    projects: [
      { name: "peer-abcdef12-shop", label: "shop", claudeAccount: "work" },
      { name: "peer-abcdef12-docs", label: "docs" },
      { name: "here", claudeAccount: "work" },
    ] as ProjectInfo[],
  });
  await show({});
  expect(document.querySelector('[aria-label^="Projects that always use Main login"]')).toBeNull();
  expect(document.querySelector('[aria-label^="Projects that always use side"]')?.textContent).toBe("No projects yet");
  await click("Projects that always use work: 1");
  expect(document.querySelector('[role="dialog"]')?.textContent).toBe("Projects that always use workshopdocsSame as Settings");
  useAppStore.setState({ projects: [] });
});

async function removeWork(conversations: number | null) {
  const remove = vi.fn(() => Promise.resolve());
  useAppStore.setState({
    projects: [
      { name: "peer-abcdef12-shop", label: "shop", claudeAccount: "work" },
      { name: "peer-abcdef12-api", label: "api", claudeAccount: "work" },
      { name: "peer-abcdef12-docs", label: "docs", claudeAccounts: ["work", "side"] },
      { name: "here", claudeAccount: "work" },
    ] as ProjectInfo[],
  });
  await show({ remove, conversations: () => Promise.resolve(conversations) });
  await click("More for work");
  await click("Remove…");
  return remove;
}

const dialog = () => document.querySelector('[aria-modal="true"]')!.textContent;
const option = (label: string) =>
  act(async () =>
    [...document.querySelectorAll("label")].find((l) => l.textContent!.startsWith(label))!.querySelector("input")!.click(),
  );

it("moves the conversations of a removed account to the main login unless told to delete them", async () => {
  const remove = await removeWork(14);
  expect(dialog()).toContain("Remove work?");
  expect(dialog()).toContain("shop and api will use your main Claude login instead.");
  expect(dialog()).toContain("docs will keep its other accounts.");
  expect(dialog()).toContain("14 conversations on this account");
  await click("Remove");
  expect(remove).toHaveBeenCalledWith("work", true);

  const again = await removeWork(14);
  await option("Delete them");
  expect(buttons()).not.toContain("Remove");
  await click("Remove and delete");
  expect(again).toHaveBeenCalledWith("work", false);
});

it("asks nothing about an account with no conversations", async () => {
  const remove = await removeWork(0);
  expect(dialog()).not.toContain("conversation");
  await click("Remove");
  expect(remove).toHaveBeenCalledWith("work", false);
});

it("says they go with the account on a computer that can't move them", async () => {
  const remove = await removeWork(null);
  expect(dialog()).toContain(
    "The Claude conversations on it will be deleted from that computer. They can't be brought back.",
  );
  await click("Remove");
  expect(remove).toHaveBeenCalledWith("work", false);
});

it("has the Add… row the settings search opens, also before any account is added", async () => {
  await show({ accounts: [] });
  const row = document.querySelector('[data-settings-row="ai.addClaudeAccount"]');
  expect(row?.querySelector("button")?.textContent).toBe("Add…");
});
