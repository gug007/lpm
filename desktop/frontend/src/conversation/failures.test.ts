import { describe, expect, it } from "vitest";
import { failures, markFailures } from "./failures";
import type { ConversationItem, ToolItem } from "./types";

const run = (id: string, subject: string, state: ToolItem["state"], extra: Partial<ToolItem> = {}): ToolItem => ({
  id, kind: "tool", what: "run", verb: "Ran", subject, state, ...extra,
});
const told = (...turn: ToolItem[]) => failures(markFailures(turn) as ToolItem[]);

describe("failures", () => {
  it("keeps a failure until the same step passes later", () => {
    const turn = [run("a", "npm test", "failed"), run("b", "npm run lint", "failed"), run("c", "npm test", "done")];
    expect(told(...turn)).toEqual({ failed: 1, fixed: 1, stuck: false });
    expect(told(run("a", "npm test", "done"))).toEqual({ failed: 0, fixed: 0, stuck: false });
  });

  it("is stuck on a failure only while no step after it worked", () => {
    const failed = run("a", "npm test", "failed");
    expect(told(failed).stuck).toBe(true);
    expect(told(failed, run("b", "ls", "done")).stuck).toBe(false);
    expect(told(run("b", "ls", "done"), failed).stuck).toBe(true);
    expect(told(failed, run("b", "ls", "done"), run("c", "npm run lint", "failed"))).toEqual({
      failed: 2, fixed: 0, stuck: true,
    });
  });

  it("takes neither a thought, a to-do update nor a step still running for one that worked", () => {
    const failed = run("a", "npm test", "failed");
    expect(told(failed, run("k", "", "done", { what: "think" })).stuck).toBe(true);
    expect(told(failed, run("d", "", "done", { what: "other", todos: [] })).stuck).toBe(true);
    expect(told(failed, run("b", "ls", "running")).stuck).toBe(true);
    const said: ConversationItem = { id: "t", kind: "text", text: "On it" };
    expect(markFailures([failed, said])[0]).toBe(failed);
  });

  it("marks a failure as the turn gets past it, keeping the copy", () => {
    const failed = run("a", "npm test", "failed");
    const other = run("b", "ls", "done");
    const passed = run("c", "npm test", "done");
    expect(markFailures([failed])[0]).toBe(failed);
    const past = markFailures([failed, other])[0];
    expect(past).toMatchObject({ id: "a", state: "failed", gotPast: true });
    expect(past).not.toHaveProperty("retried");
    expect(markFailures([failed, other])[0]).toBe(past);
    const first = markFailures([failed, other, passed])[0];
    expect(first).toMatchObject({ id: "a", state: "failed", retried: true });
    expect(first).not.toHaveProperty("gotPast");
    expect(markFailures([failed, passed])[0]).toBe(first);
  });
});
