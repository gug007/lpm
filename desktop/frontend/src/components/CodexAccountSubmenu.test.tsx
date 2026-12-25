// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const machine = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));

vi.mock("../../bridge/commands", () => ({ CodexAccounts: () => Promise.resolve(machine.current) }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../hooks/useAgentLimits", () => ({
  useAgentLimits: () => ({ limits: {}, loading: false, error: "", refresh: () => {} }),
  currentLimits: () => ({}),
}));

import { useCodexAccountsStore } from "../store/codexAccounts";
import { CodexAccountSubmenu } from "./CodexAccountSubmenu";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  useCodexAccountsStore.setState({ machines: {} });
  machine.current = {
    accounts: [{ id: "work", label: "Work" }],
    statuses: [
      { id: "default", signedIn: true, email: "me@example.com", plan: "Plus" },
      { id: "work", signedIn: false, email: "", plan: "" },
    ],
    usage: {},
    profileHome: false,
  };
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function open(props: Partial<Parameters<typeof CodexAccountSubmenu>[0]> = {}) {
  const onPick = vi.fn();
  await act(async () =>
    root.render(
      <CodexAccountSubmenu
        projectName="web"
        isCopy={false}
        onPick={onPick}
        onManage={() => {}}
        onClose={() => {}}
        {...props}
      />,
    ),
  );
  const trigger = [...host.querySelectorAll("button")].find((b) => b.textContent === "Codex account");
  if (trigger) {
    act(() => {
      trigger.parentElement!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      trigger.click();
    });
  }
  return { onPick, shown: trigger !== undefined };
}

function row(label: string): HTMLButtonElement {
  const match = [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith(label));
  if (!match) throw new Error(`no row ${label}`);
  return match;
}

describe("CodexAccountSubmenu", () => {
  it("is left out until an account is added", async () => {
    machine.current = { ...machine.current, accounts: [] };
    expect((await open()).shown).toBe(false);
  });

  it("picks the main login as an empty id, and an account by its id", async () => {
    const { onPick } = await open();
    expect(host.textContent).not.toContain("Same as parent");
    act(() => row("Main login").click());
    act(() => row("Work").click());
    expect(onPick.mock.calls).toEqual([[""], ["work"]]);
  });

  it("lets a copy follow its parent", async () => {
    const { onPick } = await open({ isCopy: true, own: "work", parent: "work" });
    expect(row("Same as parent").textContent).toContain("Work");
    act(() => row("Same as parent").click());
    expect(onPick).toHaveBeenCalledWith(null);
  });

  it("shows that a project's account was removed, and what it uses now", async () => {
    const { onPick } = await open({ own: "gone" });
    expect(row("Removed account").textContent).toContain("uses main login");
    expect(host.textContent).not.toContain("in use");
    act(() => row("Removed account").click());
    expect(onPick).not.toHaveBeenCalled();
  });

  it("has no removed account to show for one that still works", async () => {
    await open({ own: "work" });
    expect(row("Work").textContent).toContain("in use");
    expect(host.textContent).not.toContain("Removed account");
  });
});
