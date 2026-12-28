// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConversationItem, PromptItem } from "../../conversation/types";

const commands = vi.hoisted(() => ({
  AgentConversationRewound: vi.fn(() => Promise.resolve()),
  AgentConversationDetail: vi.fn(),
  AgentCheckpointPlan: vi.fn(),
  AgentCheckpointRestore: vi.fn(),
  AgentConversationImage: vi.fn(),
  SaveClipboardImage: vi.fn(),
}));
vi.mock("../../../bridge/commands", () => commands);
const agent = vi.hoisted(() => ({ rewindAgent: vi.fn(() => Promise.resolve()), rewindForResend: vi.fn(() => Promise.resolve()) }));
vi.mock("../../conversation/rewind", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../conversation/rewind")>()),
  rewindAgent: agent.rewindAgent,
}));
vi.mock("../../conversation/resend", () => ({ rewindForResend: agent.rewindForResend }));
vi.mock("../InteractivePane", () => ({ interactiveSessions: new Map() }));
vi.mock("../../terminal-io", () => ({ sendTerminalInput: vi.fn() }));
const toast = vi.hoisted(() => ({ loading: vi.fn(() => "t1"), success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }));
vi.mock("../../notifications/toast", () => ({ toast }));

const { useRewind } = await import("./useRewind");
type Rewinds = ReturnType<typeof useRewind>;

const saved: PromptItem = { id: "p1", kind: "prompt", text: "Fix it", checkpoint: "c1" };
const items: ConversationItem[] = [
  saved,
  { id: "e1", kind: "tool", what: "edit", verb: "Edited", path: "/app/a.ts", state: "done" },
  { id: "t1", kind: "text", text: "Done." },
];
const plan = { files: 1, applies: true, later: 0, headMoved: false, others: false, covered: true, since: true };

let root: Root;
let rewinds: Rewinds;
const edit = vi.fn();

function Harness({ list }: { list: ConversationItem[] }) {
  rewinds = useRewind({
    terminalId: "term",
    projectName: "app",
    session: { provider: "claude", sessionId: "s1" },
    items: list,
    working: false,
    turnLive: false,
    edit,
  });
  return null;
}

const flush = () => act(async () => {});

async function rewindAnswering(list: ConversationItem[], code: boolean) {
  act(() => root.render(<Harness list={list} />));
  let done!: Promise<void>;
  act(() => {
    done = rewinds.rewind!(list[0] as PromptItem) as unknown as Promise<void>;
  });
  await flush();
  const asked = rewinds.ask!;
  act(() => asked.answer(code));
  await act(() => done);
  return asked;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.createElement("div"));
  commands.AgentCheckpointPlan.mockResolvedValue(plan);
  commands.AgentCheckpointRestore.mockResolvedValue({ undo: "safe1" });
});

afterEach(() => {
  act(() => root.unmount());
  vi.clearAllMocks();
});

describe("useRewind with lpm's checkpoints", () => {
  it("rewinds Claude's chat only and puts the files back itself", async () => {
    const asked = await rewindAnswering(items, true);
    expect(commands.AgentCheckpointPlan).toHaveBeenCalledWith("app", "term", "c1", ["/app/a.ts"], true);
    expect(asked.plan.files).toEqual({ count: 1, whole: false, others: false });
    expect(asked.plan.checkpoint).toBe("c1");
    expect(agent.rewindAgent).toHaveBeenCalledWith("term", expect.objectContaining({ prompt: "Fix it" }), false);
    expect(commands.AgentCheckpointRestore).toHaveBeenCalledWith("app", "term", "c1", false, true);
    const options = toast.success.mock.calls[0][1] as unknown as { actions: { label: string }[] };
    expect(options.actions.map((a) => a.label)).toEqual(["Undo"]);
    expect(edit).toHaveBeenCalledWith("Fix it");
  });

  it("marks the chat gone back before the files are, so a prompt sent meanwhile stays in it", async () => {
    await rewindAnswering(items, true);
    const [marked] = commands.AgentConversationRewound.mock.invocationCallOrder;
    const [restored] = commands.AgentCheckpointRestore.mock.invocationCallOrder;
    expect(marked).toBeLessThan(restored);
  });

  it("puts every file back when the chat's changes won't come off alone", async () => {
    commands.AgentCheckpointPlan.mockResolvedValue({ ...plan, files: 4, applies: false, others: true });
    const asked = await rewindAnswering(items, true);
    expect(asked.plan.files).toEqual({ count: 4, whole: true, others: true });
    expect(commands.AgentCheckpointRestore).toHaveBeenCalledWith("app", "term", "c1", true, true);
  });

  it("expects every file back from a computer on an older lpm", async () => {
    commands.AgentCheckpointPlan.mockResolvedValue({ ...plan, files: 3, since: undefined });
    const asked = await rewindAnswering(items, true);
    expect(asked.plan.files).toEqual({ count: 1, whole: true, others: false });
    expect(commands.AgentCheckpointRestore).toHaveBeenCalledWith("app", "term", "c1", true, true);
  });

  it("leaves the files to Claude when lpm doesn't hold every one", async () => {
    commands.AgentCheckpointPlan.mockResolvedValue({ ...plan, covered: false });
    const asked = await rewindAnswering(items, true);
    expect(asked.plan.checkpoint).toBeUndefined();
    expect(agent.rewindAgent).toHaveBeenCalledWith("term", expect.anything(), true);
    expect(commands.AgentCheckpointRestore).not.toHaveBeenCalled();
  });

  it("leaves the files to Claude when lpm saved none for the turn", async () => {
    const unsaved = [{ ...saved, checkpoint: undefined }, ...items.slice(1)];
    await rewindAnswering(unsaved, true);
    expect(commands.AgentCheckpointPlan).not.toHaveBeenCalled();
    expect(agent.rewindAgent).toHaveBeenCalledWith("term", expect.anything(), true);
    expect(commands.AgentCheckpointRestore).not.toHaveBeenCalled();
  });

  it("touches no files for a chat-only rewind", async () => {
    await rewindAnswering(items, false);
    expect(agent.rewindAgent).toHaveBeenCalledWith("term", expect.anything(), false);
    expect(commands.AgentCheckpointRestore).not.toHaveBeenCalled();
  });

  it("says when Claude went back but the files couldn't, with the prompt back all the same", async () => {
    commands.AgentCheckpointRestore.mockRejectedValue("Wait for the agent to finish.");
    await rewindAnswering(items, true);
    expect(commands.AgentConversationRewound).toHaveBeenCalledWith("app", "claude", "s1", "p1");
    expect(edit).toHaveBeenCalledWith("Fix it");
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      "Claude went back, but lpm couldn't put the files back. Wait for the agent to finish.",
      { id: "t1" },
    );
  });

  it("sends an edited prompt on when only the files couldn't go back", async () => {
    commands.AgentCheckpointRestore.mockRejectedValue("No.");
    act(() => root.render(<Harness list={items} />));
    let done!: Promise<boolean>;
    act(() => {
      done = rewinds.resend!(saved);
    });
    await flush();
    act(() => rewinds.ask!.answer(true));
    expect(await act(() => done)).toBe(true);
    expect(commands.AgentConversationRewound).toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Claude went back, but lpm couldn't put the files back. No.", { id: "t1" });
  });

  it("rewinds for a resend the same way", async () => {
    act(() => root.render(<Harness list={items} />));
    let done!: Promise<boolean>;
    act(() => {
      done = rewinds.resend!(saved);
    });
    await flush();
    act(() => rewinds.ask!.answer(true));
    expect(await act(() => done)).toBe(true);
    expect(agent.rewindForResend).toHaveBeenCalledWith("term", "p1", false, expect.any(Function), expect.any(Function));
    expect(commands.AgentCheckpointRestore).toHaveBeenCalledWith("app", "term", "c1", false, true);
  });

  it("puts the prompt's pictures back with its words", async () => {
    const seen: PromptItem = { id: "p3", kind: "prompt", text: "What's wrong here?", images: 2 };
    commands.AgentConversationImage.mockResolvedValue({ mime: "image/png", data: "AAAA" });
    commands.SaveClipboardImage.mockResolvedValueOnce("/tmp/1.png").mockResolvedValueOnce("/tmp/2.png");
    await rewindAnswering([seen], false);
    expect(edit).toHaveBeenCalledWith("[Image #1] [Image #2] What's wrong here?", { 1: "/tmp/1.png", 2: "/tmp/2.png" });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("puts back what it can read and says a picture is missing", async () => {
    const seen: PromptItem = { id: "p4", kind: "prompt", text: "And here?", images: 1 };
    commands.AgentConversationImage.mockRejectedValue(new Error("gone"));
    await rewindAnswering([seen], false);
    expect(edit).toHaveBeenCalledWith("And here?");
    expect(toast.error).toHaveBeenCalledWith("Couldn't add the image");
  });

  it("puts all of a long prompt back, and rewinds nothing when it can't be read", async () => {
    const long: PromptItem = { id: "p2", kind: "prompt", text: "Count the log: 10:00 sav…", cut: true };
    commands.AgentConversationDetail.mockRejectedValueOnce(new Error("offline"));
    await rewindAnswering([long], false);
    expect(agent.rewindAgent).not.toHaveBeenCalled();
    expect(edit).not.toHaveBeenCalled();
    commands.AgentConversationDetail.mockResolvedValue({ ok: true, item: "p2", parts: [{ style: "markdown", text: "All of it" }] });
    await rewindAnswering([long], false);
    expect(edit).toHaveBeenCalledWith("All of it");
  });
});
