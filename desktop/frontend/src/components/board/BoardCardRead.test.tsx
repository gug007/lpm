// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentSessionRef } from "../../agentSession";
import type { SidebarAgentRow } from "../../sidebarAgents";
import { preprocessForTTS } from "../../tts/textProcessor";

const calls = vi.hoisted(() => ({ read: vi.fn(), togglePause: vi.fn() }));
vi.mock("../../store/tts", async () => {
  const { create } = await import("zustand");
  return { useTTSStore: create(() => ({ status: "idle", origin: null, progress: 0, duration: 0, ...calls })) };
});
const settings = vi.hoisted(() => ({ ttsEnabled: true }));
vi.mock("../../store/settings", () => ({
  useSettingsStore: (select: (s: typeof settings) => unknown) => select(settings),
}));
const lastAnswer = vi.hoisted(() => vi.fn<() => Promise<string | null>>());
vi.mock("../../../bridge/commands", () => ({ AgentLastAnswer: lastAnswer }));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn(), info: vi.fn() } }));

import { useTTSStore } from "../../store/tts";
import { BoardCardRead } from "./BoardCardRead";

const SESSION: AgentSessionRef = { provider: "claude", sessionId: "s1" } as AgentSessionRef;
const agent = (state: SidebarAgentRow["state"]): SidebarAgentRow => ({
  key: "a",
  keys: ["a"],
  state,
  title: "Write the CLI reference",
  provider: "Claude Code",
  shared: [],
  holdsError: false,
  terminalId: "%1",
  since: Date.now() - 60_000,
});

let host: HTMLDivElement;
let root: Root;
const onCard = vi.fn();
const button = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label^="${label}"]`);

function render(state: SidebarAgentRow["state"], session: AgentSessionRef | null = SESSION) {
  act(() =>
    root.render(
      <div onClick={onCard}>
        <BoardCardRead projectName="docs-site" agent={agent(state)} session={session}>
          <span data-mark="">52s</span>
        </BoardCardRead>
      </div>,
    ),
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.values(calls).forEach((c) => c.mockClear());
  onCard.mockClear();
  lastAnswer.mockReset();
  settings.ttsEnabled = true;
  useTTSStore.setState({ status: "idle", origin: null, progress: 0, duration: 0 });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("Read on a board card", () => {
  it("offers Read beside the mark once there's a reply, and reads the newest answer once per press", async () => {
    lastAnswer.mockResolvedValue("I wrote a **reference** page.");
    render("done");
    expect(host.querySelector("[data-mark]")).not.toBe(null);
    await act(async () => {
      button("Read the reply aloud")!.click();
      button("Read the reply aloud")!.click();
    });
    expect(lastAnswer).toHaveBeenCalledOnce();
    expect(lastAnswer).toHaveBeenCalledWith("docs-site", "claude", "s1");
    expect(calls.read).toHaveBeenCalledWith(preprocessForTTS("I wrote a **reference** page."), null, {
      projectName: "docs-site",
      terminalId: "%1",
      label: "Write the CLI reference",
    });
    expect(onCard).not.toHaveBeenCalled();
  });

  it("keeps only the mark while the agent works, with no chat, or with reading aloud off", () => {
    render("working");
    expect(button("Read the reply aloud")).toBe(null);
    render("done", null);
    expect(button("Read the reply aloud")).toBe(null);
    settings.ttsEnabled = false;
    render("done");
    expect(button("Read the reply aloud")).toBe(null);
    expect(host.querySelector("[data-mark]")).not.toBe(null);
  });

  it("shows the time left in the mark's place while its reply is read, and pauses from it", () => {
    render("done");
    act(() =>
      useTTSStore.setState({
        status: "playing",
        origin: { projectName: "docs-site", terminalId: "%1", label: "x" },
        progress: 25,
        duration: 12,
      }),
    );
    expect(host.querySelector("[data-mark]")).toBe(null);
    const toggle = button("Pause reading")!;
    expect(toggle.textContent).toBe("0:09");
    act(() => toggle.click());
    expect(calls.togglePause).toHaveBeenCalledOnce();
    expect(onCard).not.toHaveBeenCalled();
  });

  it("waits while the voice is prepared, and leaves another tab's reading alone", () => {
    render("done");
    act(() => useTTSStore.setState({ status: "loading", origin: { projectName: "docs-site", terminalId: "%1", label: "x" } }));
    expect(button("Preparing voice")!.getAttribute("aria-disabled")).toBe("true");
    expect(button("Preparing voice")!.textContent).toBe("…");
    act(() => useTTSStore.setState({ status: "playing", origin: { projectName: "app", terminalId: "%9", label: "y" } }));
    expect(host.querySelector("[data-mark]")).not.toBe(null);
  });
});
