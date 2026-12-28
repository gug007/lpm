// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog } from "../agentDialog";
import { toast } from "../notifications/toast";
import { useAskAnswer } from "../store/askAnswer";
import { useComposerAskAnswer } from "./useComposerAskAnswer";

const screen = vi.hoisted(() => ({
  dialog: null as AgentDialog | null,
  write: vi.fn(async () => "sent" as "sent" | "changed"),
  show: vi.fn(async () => true),
}));
vi.mock("../agentDialogScreen", () => ({
  readAgentDialog: () => screen.dialog,
  useAgentDialog: (id: string | null) => (id ? screen.dialog : null),
  writeAgentDialog: screen.write,
  showAgentDialog: screen.show,
  sameForm: (a: AgentDialog, b: AgentDialog) => !!a.tabs && a.tabs.length === b.tabs?.length,
}));
const drafts = vi.hoisted(() => ({ text: false, insert: vi.fn() }));
vi.mock("../store/composerDrafts", () => ({
  focusComposer: () => true,
  hasComposerText: () => drafts.text,
  insertComposerText: drafts.insert,
}));
vi.mock("../conversation/takeBack", () => ({ takeBack: vi.fn() }));
vi.mock("../notifications/toast", () => ({ toast: { error: vi.fn() } }));

const question: AgentDialog = {
  question: "Which city first?",
  details: [],
  options: [
    { key: "1", label: "Berlin", description: "", selected: true, typed: false },
    { key: "2", label: "Type something.", description: "", selected: false, typed: true, input: true, text: "Lisb" },
  ],
};

let container: HTMLDivElement;
let root: Root;
let box: ReturnType<typeof useComposerAskAnswer>;
const build = vi.fn(async (text: string) => (text.includes("[Image #1]") ? ["Like this:", " '/tmp/a.png' "] : text));

function Box() {
  box = useComposerAskAnswer("t", "h", build);
  return null;
}

function mount() {
  act(() => root.render(<Box />));
}

function target() {
  act(() => useAskAnswer.getState().set("t", { dialog: question, option: question.options[1] }));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  root = createRoot(container);
  screen.dialog = question;
  screen.write.mockClear();
  screen.show.mockClear();
  drafts.text = false;
  drafts.insert.mockClear();
  useAskAnswer.setState({ targets: {} });
});

afterEach(() => act(() => root.unmount()));

describe("the message box answering a question", () => {
  it("keeps its question while another of the form is looked at, and goes back to it to answer", async () => {
    const tabs = (at: number) => ["City", "Month"].map((label, i) => ({ label, done: false, current: i === at }));
    const city = { ...question, tabs: tabs(0) };
    screen.dialog = city;
    mount();
    act(() => useAskAnswer.getState().set("t", { dialog: city, option: city.options[1] }));
    screen.dialog = { ...question, question: "Which month?", tabs: tabs(1) };
    mount();
    expect(box.target?.dialog.question).toBe("Which city first?");
    await act(async () => void (await box.send("Lisbon", {}, false)));
    expect(screen.show).toHaveBeenCalledWith("t", city);
    expect(screen.write).toHaveBeenCalledWith("t", city, city.options[1], "Lisbon", false);
  });

  it("sends nothing when its question of the form can't be gone back to", async () => {
    mount();
    target();
    screen.show.mockResolvedValueOnce(false);
    let sent = true;
    await act(async () => void (sent = await box.send("Lisbon", {}, false)));
    expect(sent).toBe(false);
    expect(screen.write).not.toHaveBeenCalled();
  });

  it("says an answer is too long before it's sent, and keeps the question for it", async () => {
    mount();
    target();
    let sent = true;
    await act(async () => void (sent = await box.send("x".repeat(10_001), {}, false)));
    expect(sent).toBe(false);
    expect(toast.error).toHaveBeenCalledWith("That answer is too long. Keep it under 10,000 characters.");
    expect(screen.show).not.toHaveBeenCalled();
    expect(screen.write).not.toHaveBeenCalled();
    expect(box.target?.option.key).toBe("2");
    await act(async () => void (sent = await box.send("x".repeat(10_000), {}, false)));
    expect(sent).toBe(true);
  });

  it("can be sent empty to take back a choice added before", () => {
    mount();
    target();
    expect(box.clears).toBe(false);
    const own = { ...question.options[1], checked: true };
    const many = { ...question, options: [question.options[0], own] };
    screen.dialog = many;
    act(() => useAskAnswer.getState().set("t", { dialog: many, option: own }));
    expect(box.clears).toBe(true);
  });

  it("starts from what the question's box holds, when the message box is empty", () => {
    mount();
    target();
    expect(box.target?.option.key).toBe("2");
    expect(drafts.insert).toHaveBeenCalledWith("t", "h", "Lisb", false, {});
  });

  it("keeps what is already written in the message box", () => {
    drafts.text = true;
    mount();
    target();
    expect(drafts.insert).not.toHaveBeenCalled();
  });

  it("writes the message into the question, a picture as its path, and is done", async () => {
    mount();
    target();
    let sent = false;
    await act(async () => {
      sent = await box.send("Like this: [Image #1]", { "1": "/tmp/a.png" }, false);
    });
    expect(sent).toBe(true);
    expect(screen.write).toHaveBeenCalledWith("t", question, question.options[1], "Like this: '/tmp/a.png' ", false);
    expect(box.target).toBeNull();
  });

  it("sends nothing into a question that changed, and lets the message go back to normal", async () => {
    mount();
    target();
    screen.write.mockResolvedValueOnce("changed");
    let sent = true;
    await act(async () => {
      sent = await box.send("Lisbon", {}, true);
    });
    expect(sent).toBe(false);
    expect(box.target).toBeNull();
  });

  it("ends when the question leaves the screen, and when the message box goes", () => {
    mount();
    target();
    screen.dialog = null;
    mount();
    expect(useAskAnswer.getState().targets.t).toBeUndefined();
    screen.dialog = question;
    target();
    expect(useAskAnswer.getState().targets.t).toBeDefined();
    act(() => root.unmount());
    expect(useAskAnswer.getState().targets.t).toBeUndefined();
    root = createRoot(container);
  });
});
