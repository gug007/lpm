// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({
  prepare: vi.fn(),
  startTerminal: vi.fn(() => Promise.resolve("t9")),
  clearStatus: vi.fn(() => Promise.resolve()),
  stop: vi.fn(() => Promise.resolve()),
  fix: vi.fn(),
  frame: vi.fn(),
  recording: null as { since: number | null } | null,
}));

vi.mock("../../../bridge/commands", () => {
  const known: Record<string, unknown> = {
    PrepareSupportSandbox: bridge.prepare,
    StartTerminalWithCwdEnv: bridge.startTerminal,
    SearchSupportReports: () => Promise.resolve(null),
    GetVersion: () => Promise.resolve("2.16.1"),
    GetPlatform: () => Promise.resolve("darwin/arm64"),
    PickSupportFile: () => Promise.resolve("/tmp/steps.txt"),
    CheckAICLIs: () => Promise.resolve({ claude: true }),
    ClearStatus: bridge.clearStatus,
    StopTerminal: bridge.stop,
    SupportFix: bridge.fix,
    AgentConversationPoll: bridge.frame,
  };
  return new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : (known[prop as string] ?? (() => Promise.resolve(null)))),
  });
});
vi.mock("../../../bridge/runtime", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : () => () => {}) }));
vi.mock("../../support/useSupportRecording", () => ({
  useSupportRecording: () => ({ can: false, recording: bridge.recording, record: vi.fn(), stop: vi.fn() }),
}));
vi.mock("./SupportRecordingPill", () => ({ SupportRecordingPill: () => null }));
vi.mock("./SupportChat", () => ({ SupportChat: () => <p>The chat</p> }));
vi.mock("./SupportFooter", () => ({ SupportFooter: () => null }));
vi.mock("./SupportEmpty", () => ({ SupportEmpty: () => null }));
vi.mock("./SupportAgentPickers", () => ({ SupportAgentPickers: () => null }));
vi.mock("./SupportAttachMenu", () => ({
  SupportAttachMenu: ({ onPick }: { onPick: (kind: string) => void }) => (
    <button onClick={() => onPick("file")}>Attach</button>
  ),
}));

import { useAppStore } from "../../store/app";
import { useGlobalAgentStatus } from "../../store/globalAgentStatus";
import { useSupportChat } from "../../support/supportChatStore";
import { clearSupportDraft } from "../../support/supportDraft";
import { SupportModal } from "./SupportModal";

const REPORT = "When I drag a tab the terminal goes blank";
let host: HTMLDivElement;
let root: Root;

const setOpen = (open: boolean) => act(async () => useAppStore.setState({ supportOpen: open }));
const box = () => document.querySelector<HTMLElement>("[contenteditable]")!;
const page = () => document.body.textContent ?? "";
const button = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (b) => b.textContent === label || b.getAttribute("aria-label") === label,
  )!;
const press = (label: string) => act(async () => button(label).click());

const type = (text: string) =>
  act(async () => {
    box().textContent = text;
    box().dispatchEvent(new Event("input", { bubbles: true }));
  });
const enter = () =>
  act(async () => {
    box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
const escape = () =>
  act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  bridge.prepare.mockReset();
  bridge.startTerminal.mockClear();
  bridge.stop.mockClear();
  clearSupportDraft();
  useSupportChat.setState({ chat: null });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root.render(<SupportModal />));
  await setOpen(true);
});

afterEach(async () => {
  await act(async () => root.unmount());
  useAppStore.setState({ supportOpen: false });
  document.body.innerHTML = "";
});

describe("SupportModal", () => {
  it("clears its agent's Done when opened, but not while it steps aside for a recording", async () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    await setOpen(false);
    bridge.recording = { since: 1 };
    await act(async () => {
      useSupportChat.setState({ chat: { id: "1", phase: "chatting", cwd: "/tmp/lpm", terminalId: "t9", report: REPORT } as never });
      useGlobalAgentStatus.setState({
        entries: [{ key: "claude_code_s", value: "Done", paneID: "t9", priority: 0, timestamp: 1 }],
      });
    });
    await setOpen(true);
    await act(async () => void window.dispatchEvent(new Event("pointerdown")));
    expect(bridge.clearStatus).not.toHaveBeenCalled();

    await setOpen(false);
    bridge.recording = null;
    await setOpen(true);
    expect(bridge.clearStatus).toHaveBeenCalledExactlyOnceWith("__global__", "t9", "Done");
    vi.restoreAllMocks();
    useGlobalAgentStatus.setState({ entries: [] });
  });

  it("brings an unsent message and its files back after Esc", async () => {
    await type(REPORT);
    await press("Attach");
    await escape();
    expect(box()).toBeNull();

    await setOpen(true);
    expect(box().textContent).toBe(REPORT);
    expect(page()).toContain("steps.txt");
  });

  it("drops the message once it's sent", async () => {
    bridge.prepare.mockReturnValue(new Promise(() => {}));
    await type(REPORT);
    await press("Attach");
    await enter();
    expect(useSupportChat.getState().chat).toMatchObject({ report: REPORT, attachments: [{ label: "steps.txt" }] });
    expect(box().textContent).toBe("");
    expect(page()).toContain("Starting support…");

    await act(async () => useSupportChat.setState({ chat: null }));
    await setOpen(false);
    await setOpen(true);
    expect(box().textContent).toBe("");
    expect(page()).not.toContain("steps.txt");
  });

  it("says to pick a way on after a failed start, and tries again with the same report", async () => {
    bridge.prepare.mockRejectedValueOnce("Couldn't reach github.com. Check your connection.");
    await type(REPORT);
    await enter();
    expect(page()).toContain("Couldn't reach github.com. Check your connection.");
    expect(page()).toContain("Pick how to go on above");
    expect(page()).not.toContain("Starting support…");
    expect(document.querySelector(".animate-spin")).toBeNull();

    const [failed] = bridge.prepare.mock.calls[0] as [string];
    let ready = (_: unknown) => {};
    bridge.prepare.mockReturnValueOnce(new Promise((resolve) => (ready = resolve)));
    await press("Try again");
    expect(bridge.prepare).toHaveBeenLastCalledWith(failed, "2.16.1", `support-${failed}`);
    expect(page()).toContain("Starting support…");
    expect(page()).not.toContain("Couldn't reach github.com");
    expect(document.querySelector(".animate-spin")).not.toBeNull();

    await act(async () => ready({ path: "/tmp/lpm", sourceRef: "main", branch: "support/1" }));
    expect(bridge.startTerminal).toHaveBeenCalledTimes(1);
    expect(page()).toContain("The chat");
  });

  describe("New chat", () => {
    const status = (value: string) => ({ key: "claude_code_s", value, paneID: "t9", priority: 0, timestamp: 1 });
    const live = (more = {}) =>
      act(async () =>
        useSupportChat.setState({
          chat: {
            id: "1", phase: "chatting", cli: "claude", cwd: "/tmp/lpm", terminalId: "t9", report: REPORT,
            images: [], attachments: [], session: { provider: "claude", sessionId: "s" }, ...more,
          } as never,
        }),
      );
    const says = (...entries: string[]) =>
      act(async () => useGlobalAgentStatus.setState({ entries: entries.map(status) }));
    const asks = () => page().includes("End this support chat?");

    afterEach(() => useGlobalAgentStatus.setState({ entries: [] }));

    it("asks while the agent works, saying what it's doing, and goes on when kept", async () => {
      bridge.frame.mockResolvedValue({
        ok: true,
        items: [{ id: "a", kind: "tool", what: "run", verb: "Running", subject: "npm test", state: "running" }],
      });
      await live();
      await says("Running");
      await press("New chat");
      expect(page()).toContain("Claude Code is still working on it: it is running npm test. It stops, and the chat closes.");
      expect(document.activeElement?.textContent).toBe("Keep this chat");
      await press("Keep this chat");
      expect(asks()).toBe(false);
      expect(useSupportChat.getState().chat).not.toBeNull();
      expect(bridge.stop).not.toHaveBeenCalled();

      await press("New chat");
      await press("End chat");
      expect(bridge.stop).toHaveBeenCalledWith("t9");
      expect(useSupportChat.getState().chat).toBeNull();
      expect(box().textContent).toBe("");
      expect(asks()).toBe(false);
    });

    it("asks over a fix that wasn't sent, and not once it was", async () => {
      bridge.fix.mockResolvedValue({ title: "", patch: "diff" });
      await live();
      await says("Done");
      await press("New chat");
      expect(page()).toContain("Claude Code has a fix that hasn't been sent yet.");
      await press("Keep this chat");

      await live({ sentPatch: "diff" });
      await press("New chat");
      expect(asks()).toBe(false);
      expect(useSupportChat.getState().chat).toBeNull();

      await live({ pull: { number: 1, url: "", title: "" } });
      await press("New chat");
      expect(useSupportChat.getState().chat).toBeNull();
    });

    it("starts over at once when there's nothing to lose, or its agent never started", async () => {
      bridge.fix.mockResolvedValue({ title: "", patch: "" });
      await live();
      await says("Done");
      await press("New chat");
      expect(asks()).toBe(false);
      expect(useSupportChat.getState().chat).toBeNull();

      await live({ phase: "preparing", terminalId: undefined });
      await press("New chat");
      expect(useSupportChat.getState().chat).toBeNull();
    });
  });
});
