// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentState } from "../agentStatus";

const bridge = vi.hoisted(() => ({
  status: vi.fn(),
  fix: vi.fn(),
  account: vi.fn(),
  pull: vi.fn(),
}));
vi.mock("../../bridge/commands", () => ({
  SupportGithubStatus: bridge.status,
  SupportFix: bridge.fix,
  SupportGithubAccount: bridge.account,
  SupportPull: bridge.pull,
}));

import { useSupportChat } from "./supportChatStore";
import { useSupportHandoff } from "./useSupportHandoff";

let handoff: ReturnType<typeof useSupportHandoff>;
function Probe({ state }: { state: AgentState | null }) {
  handoff = useSupportHandoff({ id: "chat-1", report: "Port 3000 stays taken" }, state, true);
  return null;
}

let container: HTMLDivElement;
let root: Root;

async function show(state: AgentState | null) {
  await act(async () => root.render(<Probe state={state} />));
  await act(async () => {});
}

beforeEach(() => {
  bridge.status.mockReset().mockResolvedValue("signedOut");
  bridge.fix.mockReset().mockResolvedValue({ title: "Free the port", patch: "diff --git a b" });
  bridge.account.mockReset().mockResolvedValue("sam-dev");
  bridge.pull.mockReset().mockResolvedValue(null);
  useSupportChat.getState().begin({
    id: "chat-1",
    report: "Port 3000 stays taken",
    images: [],
    attachments: [],
    cli: "claude",
    model: "",
    effort: "",
    phase: "chatting",
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("useSupportHandoff", () => {
  it("says GitHub is ready, with the account, once a stuck fix can go", async () => {
    await show("idle");
    expect(handoff.fix?.github).toBe("signedOut");
    expect(handoff.ready).toBeNull();

    bridge.status.mockResolvedValue(null);
    await act(async () => void (await handoff.recheckGithub()));
    expect(handoff.fix).toBeNull();
    expect(handoff.ready).toEqual({ login: "sam-dev" });
  });

  it("forgets it once the agent works again", async () => {
    await show("idle");
    bridge.status.mockResolvedValue(null);
    await act(async () => void (await handoff.recheckGithub()));
    expect(handoff.ready).not.toBeNull();
    await show("working");
    expect(handoff.ready).toBeNull();
  });

  it("puts the pull request the agent opened on the chat once GitHub is ready", async () => {
    const pull = { number: 412, url: "https://github.com/gug007/lpm/pull/412", title: "Free a project's ports" };
    bridge.status.mockResolvedValue(null);
    bridge.pull.mockResolvedValue(pull);
    await show("idle");
    expect(bridge.pull).toHaveBeenCalledWith("chat-1");
    expect(useSupportChat.getState().chat?.pull).toEqual(pull);
  });

  it("says nothing when no fix waited on GitHub", async () => {
    bridge.status.mockResolvedValue(null);
    await show("idle");
    await act(async () => void (await handoff.recheckGithub()));
    expect(handoff.fix).toBeNull();
    expect(handoff.ready).toBeNull();
    expect(bridge.account).not.toHaveBeenCalled();
  });
});
