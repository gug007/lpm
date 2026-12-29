// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../bridge/runtime", () => ({
  EventsOn: vi.fn(() => () => {}),
  OnFileDrop: vi.fn(),
  OnFileDropOff: vi.fn(),
}));
vi.mock("../../../bridge/commands", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ListAgentSessions: vi.fn(async () => ({ sessions: [], hasMore: false })),
  CodexAccounts: vi.fn(() => new Promise(() => {})),
}));

import type { RemoteAgentLaunch } from "../../remoteAgentTabs";
import { closeAccountSignIn, useAccountSignIn } from "../../store/accountSignIn";
import { useAccountsStore } from "../../store/accounts";
import { useAppStore } from "../../store/app";
import { useClaudePoolStore, type ClaudePool } from "../../store/claudePool";
import { useCodexAccountsStore } from "../../store/codexAccounts";
import type { ActionInfo, ProjectInfo } from "../../types";
import { EmptyTerminalState } from "./EmptyTerminalState";

const yes = { signedIn: true, email: "ada@example.com" };
const no = { signedIn: false, email: "" };
const onOpenAgent = vi.fn<(launch: RemoteAgentLaunch) => void>();
const onRunAction = vi.fn();
let container: HTMLDivElement;
let root: Root;

const render = (actions: ActionInfo[] = []) =>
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
          onRunCommand={() => {}}
          onOpenAgent={onOpenAgent}
          onRunAction={onRunAction}
          onResumeRow={() => {}}
          onResumeSession={() => {}}
          onOpenLayout={() => {}}
          newTabAsked={false}
          onNewTabHandled={() => {}}
        />
      </QueryClientProvider>,
    ),
  );

const click = (el: Element | null | undefined) => act(async () => (el as HTMLElement).click());
const tab = (name: string) =>
  click([...container.querySelectorAll('[role="radio"]')].find((t) => t.textContent?.endsWith(name)));
const account = () => container.querySelector<HTMLButtonElement>('button[aria-label^="Account:"]');
const start = (name: string) =>
  click([...container.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(`Start ${name}`)));
const pick = async (name: string) => {
  await click(account());
  const rows = [...document.querySelectorAll('[aria-label="Start this session on"] button')];
  await click(rows.find((r) => r.textContent?.startsWith(name)));
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
  onOpenAgent.mockClear();
  onRunAction.mockClear();
  useAppStore.setState({ projects: [{ name: "shop", claudeAccount: "work", root: "/tmp/shop" }] as ProjectInfo[] });
  useAccountsStore.setState({
    accounts: [{ id: "work", label: "Work" }, { id: "side", label: "Side" }],
    statuses: { default: yes, work: yes, side: no },
  });
  useClaudePoolStore.setState({ pool: { accounts: [], pools: [], active: false } as unknown as ClaudePool });
  useCodexAccountsStore.setState({
    machines: {
      "": {
        accounts: [{ id: "studio", label: "Studio" }],
        statuses: { default: { ...yes, plan: "" }, studio: { ...yes, plan: "" } },
        usage: {},
        profileHome: false,
      },
    },
  });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("the launchpad's account", () => {
  it("names the project's account, and starts on it with nothing picked", async () => {
    await render();
    await tab("Claude");
    expect(account()?.textContent).toBe("Work");
    await start("Claude");
    expect(onOpenAgent.mock.calls[0][0]).not.toHaveProperty("account");
  });

  it("starts one session on the account picked, then goes back to the project's", async () => {
    await render();
    await tab("Claude");
    await pick("Main login");
    expect(account()?.textContent).toBe("Main login");
    await start("Claude");
    expect(onOpenAgent.mock.calls[0][0]).toMatchObject({ agent: "claude", account: "default" });
    expect(useAppStore.getState().projects[0].claudeAccount).toBe("work");
    expect(account()?.textContent).toBe("Work");
  });

  it("signs a signed-out account in before it is picked", async () => {
    await render();
    await tab("Claude");
    await pick("Side");
    expect(useAccountSignIn.getState().asked?.account).toEqual({ id: "side", label: "Side" });
    await act(async () => closeAccountSignIn(false));
    expect(account()?.textContent).toBe("Work");
    await pick("Side");
    await act(async () => closeAccountSignIn(true));
    expect(account()?.textContent).toBe("Side");
  });

  it("offers Codex's own accounts, through the project's button too", async () => {
    const codex = { name: "codex", label: "Codex", cmd: "codex", type: "terminal" } as ActionInfo;
    await render([codex]);
    await tab("Codex");
    expect(account()?.textContent).toBe("Main login");
    await pick("Studio");
    await start("Codex");
    expect(onRunAction).toHaveBeenCalledWith(codex, { prompt: undefined, account: { tool: "codex", id: "studio" } });
  });

  it("shows nothing for a terminal, or with one account", async () => {
    await render();
    expect(account()).toBeNull();
    useAccountsStore.setState({ accounts: [] });
    await tab("Claude");
    expect(account()).toBeNull();
  });
});
