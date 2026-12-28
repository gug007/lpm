import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog } from "../agentDialog";

const takeBack = vi.hoisted(() => vi.fn());
const drafts = vi.hoisted(() => ({ text: false, insert: vi.fn() }));
vi.mock("./takeBack", () => ({ takeBack }));
vi.mock("../agentDialogScreen", () => ({
  sameForm: (a: AgentDialog, b: AgentDialog) =>
    !!a.tabs && !!b.tabs && a.tabs.map((tab) => tab.label).join() === b.tabs.map((tab) => tab.label).join(),
}));
vi.mock("../store/composerDrafts", () => ({
  hasComposerText: () => drafts.text,
  insertComposerText: drafts.insert,
}));

const { asWritten, forgetOwnAnswers, handBackOwnAnswer, noteOwnAnswer } = await import("./ownAnswer");

const written = { text: "Like this: [Image #1]", images: { "1": "/tmp/a.png" } };
const asks = (question: string, ...tabs: string[]): AgentDialog => ({
  question,
  details: [],
  options: [],
  ...(tabs.length > 0 && { tabs: tabs.map((label) => ({ label, done: false, current: false })) }),
});
const answer = { dialog: asks("What style?"), written, typed: "Like this: '/tmp/a.png'", historyKey: "h" };

afterEach(() => {
  forgetOwnAnswers("t");
  takeBack.mockReset();
  drafts.insert.mockReset();
  drafts.text = false;
});

describe("an answer handed back by a cancelled question", () => {
  it("is looked for as it was typed, and goes in the message box as it was written", async () => {
    takeBack.mockImplementation(async (_id, answers) => answers[0]);
    noteOwnAnswer("t", answer);
    expect(handBackOwnAnswer("t")).toBe(true);
    await Promise.resolve();
    expect(takeBack.mock.calls[0][1][0].text).toBe("Like this: '/tmp/a.png'");
    expect(drafts.insert).toHaveBeenCalledWith("t", "h", written.text, true, written.images);
    expect(handBackOwnAnswer("t")).toBe(false);
  });

  it("comes with the form's others, each question's last, as Claude puts them all back", async () => {
    takeBack.mockImplementation(async (_id, answers) => answers[0]);
    const own = (question: string, text: string) =>
      noteOwnAnswer("t", { dialog: asks(question, "Font", "Accent"), written: { text, images: {} }, typed: text, historyKey: "h" });
    own("Which font?", "Georgia");
    own("Which accent?", "Teal");
    own("Which accent?", "Plum");
    handBackOwnAnswer("t");
    await Promise.resolve();
    expect(drafts.insert.mock.calls.map((call) => call[2])).toEqual(["Georgia", "Plum"]);
  });

  it("doesn't come with another question, whose own answer it isn't", () => {
    noteOwnAnswer("t", answer);
    expect(handBackOwnAnswer("t", asks("Which size?"))).toBe(false);
    expect(handBackOwnAnswer("t")).toBe(false);
    expect(takeBack).not.toHaveBeenCalled();
  });

  it("isn't one emptied since", () => {
    noteOwnAnswer("t", answer);
    noteOwnAnswer("t", { ...answer, typed: "", written: { text: "", images: {} } });
    expect(handBackOwnAnswer("t", answer.dialog)).toBe(false);
  });

  it("leaves what is written in the message box by now alone", async () => {
    takeBack.mockImplementation(async (_id, answers) => answers[0]);
    drafts.text = true;
    noteOwnAnswer("t", answer);
    handBackOwnAnswer("t");
    await Promise.resolve();
    expect(takeBack).toHaveBeenCalled();
    expect(drafts.insert).not.toHaveBeenCalled();
  });

  it("isn't looked for without one given, or after the next prompt", () => {
    expect(handBackOwnAnswer("t")).toBe(false);
    noteOwnAnswer("t", answer);
    forgetOwnAnswers("t");
    expect(handBackOwnAnswer("t")).toBe(false);
    expect(takeBack).not.toHaveBeenCalled();
  });
});

describe("an answer taken up again", () => {
  it("comes back with its lines and pictures, which the question's box runs together", () => {
    noteOwnAnswer("t", { dialog: asks("Which color?"), written: { text: "Teal\nlike the logo", images: {} }, typed: "Teal\nlike the logo", historyKey: "h" });
    expect(asWritten("t", "Teal like the logo").text).toBe("Teal\nlike the logo");
    expect(asWritten("t", "Teal")).toEqual({ text: "Teal", images: {} });
  });
});
