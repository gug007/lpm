// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ record: vi.fn(async () => {}), send: vi.fn(), toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), dismiss: vi.fn() }) }));
vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: () => {},
  EventsEmit: () => {},
  EventsOn: () => () => {},
  OnFileDrop: () => {},
  OnFileDropOff: () => {},
}));
vi.mock("../../bridge/commands", async (importOriginal) => {
  const names = Object.keys(await importOriginal<Record<string, unknown>>());
  return { ...Object.fromEntries(names.map((name) => [name, async () => null])) };
});
vi.mock("../notifications/toast", () => ({ toast: mocks.toast }));
vi.mock("../store/messageHistory", async (original) => ({ ...(await original<object>()), recordMessage: mocks.record }));
vi.mock("../store/terminalTargets", async (original) => ({ ...(await original<object>()), sendToTerminal: mocks.send }));

import { useTerminalTargets } from "../store/terminalTargets";
import { mountComposer, TERMINAL } from "./mountComposer";

let box: Awaited<ReturnType<typeof mountComposer>>;
afterEach(() => box.unmount());
beforeEach(() => vi.clearAllMocks());

const pick = async (label: string) => {
  await box.click(box.button("More send options"));
  await box.click([...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith(label)));
};

const IMAGES = { 1: "/pics/a.png" };

describe("Send in a fork", () => {
  it("starts the fork on the prompt and clears it here, sending nothing to this tab", async () => {
    const onFork = vi.fn(async () => ({ id: "t9", label: "Claude (fork)", historyKey: "hk-9" }));
    box = await mountComposer({ canFork: true, onFork }, { text: "Why one? [Image #1]", images: IMAGES });
    await pick("Send in a fork");
    expect(onFork).toHaveBeenCalledWith(["Why one? ", expect.stringContaining("/pics/a.png")]);
    expect(box.sent).toEqual([]);
    expect(box.prompt().text).toBe("");
    expect(mocks.record).toHaveBeenCalledWith(expect.objectContaining({ terminalId: "hk-9", text: "Why one? [Image #1]" }));
  });

  it("keeps the prompt when no fork could open", async () => {
    box = await mountComposer({ canFork: true, onFork: async () => null }, { text: "Why one?" });
    await pick("Send in a fork");
    expect(box.prompt().text).toBe("Why one?");
  });

  it("is offered only where the conversation can be forked", async () => {
    box = await mountComposer({ canFork: false }, { text: "Why one?" });
    await box.click(box.button("More send options"));
    expect(document.body.textContent).toContain("Send to another tab");
    expect(document.body.textContent).not.toContain("Send in a fork");
  });
});

describe("Send to several tabs", () => {
  const tab = (id: string, label: string) => ({ id, label, emoji: "", historyKey: `hk-${id}` });
  const sendToBoth = async () => {
    useTerminalTargets.setState({ byProject: { web: [tab(TERMINAL, "Claude"), tab("t2", "Codex"), tab("t3", "Shell")] } });
    box = await mountComposer({}, { text: "Commit and stop" });
    await pick("Send to another tab");
    for (const tick of document.querySelectorAll<HTMLInputElement>("[role=dialog] input[type=checkbox]")) await box.click(tick);
    await box.click([...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Send to 2 tabs")));
  };

  it("runs it in each and says so once", async () => {
    mocks.send.mockReturnValue(true);
    await sendToBoth();
    expect(mocks.send.mock.calls.map((c) => c[1])).toEqual(["t2", "t3"]);
    expect(mocks.toast.success.mock.calls).toEqual([["Sent to 2 tabs"]]);
    expect(box.prompt().text).toBe("");
  });

  it("names the one that didn't take it and keeps the prompt", async () => {
    mocks.send.mockImplementation((_project: string, id: string) => id === "t2");
    await sendToBoth();
    expect(mocks.toast.error.mock.calls[0][0]).toMatch(/^Shell in .+ couldn't take the prompt$/);
    expect(mocks.toast.success).not.toHaveBeenCalled();
    expect(box.prompt().text).toBe("Commit and stop");
    expect(mocks.record).toHaveBeenCalledTimes(1);
  });
});
