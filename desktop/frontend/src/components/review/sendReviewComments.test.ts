import { beforeEach, describe, expect, it, vi } from "vitest";
import { projectComments, useReviewComments } from "../../store/reviewComments";
import type { TerminalTargetInfo } from "../../store/terminalTargets";

const held = vi.hoisted(() => ({ value: false }));
const sent = vi.hoisted(() => ({ ok: true, calls: [] as [string, string, string][] }));

vi.mock("../../conversation/heldFromAgent", () => ({ heldFromAgent: () => held.value }));
vi.mock("../../notifications/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../store/terminalTargets", () => ({
  sendToTerminal: (project: string, id: string, text: string) => {
    sent.calls.push([project, id, text]);
    return sent.ok;
  },
}));

const { agentTargets, sendReviewComments } = await import("./sendReviewComments");

const claude: TerminalTargetInfo = { id: "t1", label: "", emoji: "", historyKey: "h1", agent: "claude" };

function comment(body: string) {
  const { start, type, save } = useReviewComments.getState();
  const id = start("p", { path: "a.ts", side: "new", line: projectComments("p").length + 1, code: "x" });
  type(id, body);
  if (body) save("p", id);
  return id;
}

describe("sendReviewComments", () => {
  beforeEach(() => {
    useReviewComments.setState({ byProject: {}, drafts: {} });
    held.value = false;
    sent.ok = true;
    sent.calls = [];
  });

  it("sends the saved comments as one prompt and keeps a box still being typed in", () => {
    comment("one");
    comment("two");
    const typing = comment("");
    expect(sendReviewComments("p", claude)).toBe(true);
    expect(sent.calls).toHaveLength(1);
    expect(sent.calls[0][1]).toBe("t1");
    expect(sent.calls[0][2]).toContain("left 2 comments");
    expect(projectComments("p").map((c) => c.id)).toEqual([typing]);
  });

  it("sends a saved comment open for editing as it now reads", () => {
    const id = comment("Rename to sessionToken.");
    const { edit, type } = useReviewComments.getState();
    edit("p", id);
    type(id, "Rename to sessionToken and update every caller.");
    expect(sendReviewComments("p", claude)).toBe(true);
    expect(sent.calls[0][2]).toContain("Rename to sessionToken and update every caller.");
    expect(projectComments("p")).toEqual([]);
  });

  it("sends the saved words when the open box was emptied, as saving it would keep them", () => {
    const id = comment("Rename to sessionToken.");
    const { edit, type } = useReviewComments.getState();
    edit("p", id);
    type(id, "  ");
    expect(sendReviewComments("p", claude)).toBe(true);
    expect(sent.calls[0][2]).toContain("Rename to sessionToken.");
  });

  it("keeps every comment when the agent isn't there or the prompt couldn't go", () => {
    comment("one");
    held.value = true;
    expect(sendReviewComments("p", claude)).toBe(false);
    expect(sent.calls).toHaveLength(0);
    held.value = false;
    sent.ok = false;
    expect(sendReviewComments("p", claude)).toBe(false);
    expect(projectComments("p")).toHaveLength(1);
  });

  it("offers only tabs whose agent is still running", () => {
    const shell = { ...claude, id: "t2", agent: "" };
    const ended = { ...claude, id: "t3", ended: true };
    expect(agentTargets([claude, shell, ended]).map((t) => t.id)).toEqual(["t1"]);
    expect(agentTargets(undefined)).toEqual([]);
  });
});
