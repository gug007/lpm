// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const limits = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));

vi.mock("../../bridge/commands", () => ({}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../hooks/useAgentLimits", () => ({
  useAgentLimits: () => ({ limits: limits.current, loading: false, error: "", refresh: () => {} }),
  currentLimits: () => limits.current,
}));

import { useAccountsStore } from "../store/accounts";
import { ClaudeAccountSubmenu } from "./ClaudeAccountSubmenu";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  useAccountsStore.setState({
    accounts: [
      { id: "work", label: "Work" },
      { id: "side", label: "Side" },
    ],
    statuses: {
      work: { signedIn: true, email: "" },
      side: { signedIn: false, email: "" },
    },
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function open(props: Partial<Parameters<typeof ClaudeAccountSubmenu>[0]> = {}) {
  const onPick = vi.fn();
  const onClose = vi.fn();
  const onChooseList = vi.fn();
  act(() =>
    root.render(
      <ClaudeAccountSubmenu
        projectName="web"
        own={{ kind: "main" }}
        isCopy={false}
        onPick={onPick}
        onChooseList={onChooseList}
        onManage={() => {}}
        onClose={onClose}
        {...props}
      />,
    ),
  );
  const trigger = [...host.querySelectorAll("button")].find((b) => b.textContent === "Claude account");
  act(() => {
    trigger!.parentElement!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    trigger!.click();
  });
  return { onPick, onClose, onChooseList };
}

function row(label: string): HTMLButtonElement {
  const match = [...host.querySelectorAll("button")].find((b) =>
    b.querySelector("span.truncate")?.textContent === label,
  );
  if (!match) throw new Error(`no row ${label}`);
  return match;
}

const checked = (label: string) =>
  row(label).querySelector('polyline[points="20 6 9 17 4 12"]') !== null;

describe("ClaudeAccountSubmenu", () => {
  it("renders nothing until an account exists", () => {
    useAccountsStore.setState({ accounts: [] });
    act(() =>
      root.render(
        <ClaudeAccountSubmenu
          projectName="web"
          own={{ kind: "main" }}
          isCopy={false}
          onPick={() => {}}
          onChooseList={() => {}}
          onManage={() => {}}
          onClose={() => {}}
        />,
      ),
    );
    expect(host.textContent).toBe("");
  });

  it("checks the main accounts for a project on them", () => {
    open();
    expect(checked("Same as Settings")).toBe(true);
    expect(checked("Main login")).toBe(false);
    expect(checked("Work")).toBe(false);
    expect(host.textContent).not.toContain("Same as parent");
  });

  it("checks the pinned account and flags one that is signed out", () => {
    open({ own: { kind: "pin", id: "side" } });
    expect(checked("Side")).toBe(true);
    expect(checked("Same as Settings")).toBe(false);
    expect(row("Side").textContent).toContain("Sign in…Signed out. Sign in, then use it here");
  });

  it("shows a pin whose account was removed, and what it uses now", () => {
    const { onPick, onClose } = open({ own: { kind: "pin", id: "gone" } });
    expect(checked("Removed account")).toBe(true);
    expect(row("Removed account").textContent).toContain("uses main login");
    expect(checked("Main login")).toBe(false);
    act(() => row("Removed account").click());
    expect(onPick).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("has no removed account to show for a pin that still works", () => {
    open({ own: { kind: "pin", id: "work" } });
    expect(host.textContent).not.toContain("Removed account");
  });

  it("checks the main login when it is pinned", () => {
    const { onPick } = open({ own: { kind: "pin", id: "" } });
    expect(checked("Main login")).toBe(true);
    expect(checked("Same as Settings")).toBe(false);
    act(() => row("Same as Settings").click());
    expect(onPick).toHaveBeenCalledWith({ kind: "main" });
  });

  it("lets a copy follow its parent", () => {
    const { onPick, onClose } = open({ isCopy: true, own: { kind: "parent" }, parent: { kind: "pin", id: "work" } });
    expect(checked("Same as parent")).toBe(true);
    expect(checked("Same as Settings")).toBe(false);
    expect(row("Same as parent").textContent).toContain("Work");
    act(() => row("Same as parent").click());
    expect(onPick).toHaveBeenCalledWith({ kind: "parent" });
    expect(onClose).toHaveBeenCalled();
  });

  it("checks the main accounts on a copy that left its parent's choice", () => {
    open({ isCopy: true, own: { kind: "main" } });
    expect(checked("Same as Settings")).toBe(true);
    expect(checked("Same as parent")).toBe(false);
  });

  it("checks and opens the project's own list", () => {
    const { onChooseList } = open({ own: { kind: "list", ids: ["work", "default"] } });
    expect(checked("Choose accounts…")).toBe(true);
    expect(row("Choose accounts…").textContent).toContain("Work, Main login");
    act(() => row("Choose accounts…").click());
    expect(onChooseList).toHaveBeenCalled();
  });

  it("checks nothing for projects that differ", () => {
    open({ own: null, isCopy: true, parent: null });
    expect(host.querySelectorAll("button[aria-current]")).toHaveLength(0);
  });

  it("shows each account's usage as the sidebar does: the weekly number, both limits in words", () => {
    const now = Math.floor(Date.now() / 1000);
    limits.current = {
      "claude:work": {
        provider: "claude",
        accountId: "work",
        fiveHour: { usedPercent: 41, resetsAt: now + 3 * 3600 },
        weekly: { usedPercent: 96, resetsAt: now + 2 * 86400 },
        updatedAt: Date.now(),
      },
    };
    open();
    const text = row("Work").textContent ?? "";
    expect(text).toContain("2d96%");
    expect(text).toContain("weekly 96% used · 5-hour 41% used");
    expect(row("Main login").textContent).toContain("—");
    limits.current = {};
  });

  it("says under an account that its 5-hour limit is used up, beside the weekly number", () => {
    const now = Math.floor(Date.now() / 1000);
    limits.current = {
      "claude:work": {
        provider: "claude",
        accountId: "work",
        fiveHour: { usedPercent: 100, resetsAt: now + 105 * 60 },
        weekly: { usedPercent: 30, resetsAt: now + 4 * 86400 },
        updatedAt: Date.now(),
      },
    };
    open();
    expect(row("Work").textContent).toContain("4d30%");
    expect(row("Work").textContent).toContain("5-hour limit hit, resets in 1h 45m");
    expect(row("Main login").textContent).not.toContain("limit");
    limits.current = {};
  });

  it("fills the row in use and tags it, and no other", () => {
    open({ own: { kind: "pin", id: "work" } });
    const filled = [...host.querySelectorAll("button[aria-current]")];
    expect(filled).toEqual([row("Work")]);
    expect(row("Work").textContent).toContain("in use");
    expect(row("Side").textContent).not.toContain("in use");
  });

  it("names the account a login is shared with", () => {
    useAccountsStore.setState({
      statuses: {
        work: { signedIn: true, email: "", sameAs: "default" },
        side: { signedIn: true, email: "" },
      },
    });
    open();
    expect(row("Work").textContent).toContain("Same login as Main login");
    expect(row("Side").textContent).not.toContain("Same login as");
  });

  it("picks an account by id", () => {
    const { onPick } = open();
    act(() => row("Work").click());
    expect(onPick).toHaveBeenCalledWith({ kind: "pin", id: "work" });
  });
});
