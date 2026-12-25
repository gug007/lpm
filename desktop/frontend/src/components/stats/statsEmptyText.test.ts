import { describe, expect, it } from "vitest";
import { shortUsageDate } from "../../agentUsageFormat";
import type { UsageMachine } from "../../types";
import { statsEmptyText } from "./statsEmptyText";

const local: UsageMachine = {
  id: "local",
  name: "Studio",
  platform: "macos",
  local: true,
  connected: true,
};
const laptop: UsageMachine = { ...local, id: "aaaaaaaa", name: "MacBook Pro", local: false };

const text = (over: Partial<Parameters<typeof statsEmptyText>[0]> = {}) =>
  statsEmptyText({
    days: 1,
    machine: "all",
    machines: [local],
    earlier: 7,
    today: "2026-12-25",
    ...over,
  });

describe("statsEmptyText", () => {
  it("speaks of the period shown and offers one with usage", () => {
    expect(text()).toEqual({
      title: "No agent usage today",
      body: "Claude Code and Codex haven't run in your local projects since midnight. Earlier days are still here.",
      action: "See the last 7 days",
    });
    const week = text({ days: 7, earlier: 0 });
    expect(week.title).toBe("No agent usage in the last 7 days");
    expect(week.body).toContain(`since ${shortUsageDate("2026-12-19")}.`);
    expect(week.action).toBe("See all time");
  });

  it("promises no earlier days until they are known to exist", () => {
    const unknown = text({ earlier: undefined });
    expect(unknown.title).toBe("No agent usage today");
    expect(unknown.body).not.toContain("Earlier days");
    expect(unknown.action).toBeUndefined();
  });

  it("says there is none yet when the whole history is empty", () => {
    for (const never of [text({ earlier: null }), text({ days: 0, earlier: undefined })]) {
      expect(never.title).toBe("No local agent usage yet");
      expect(never.action).toBeUndefined();
    }
  });

  it("names the computers it speaks of", () => {
    const machines = [local, laptop];
    expect(text({ machines }).body).toContain("in your projects on 2 Macs since");
    expect(text({ machines: [local, { ...laptop, connected: false }] }).body).toContain(
      "in your projects on 1 of your 2 Macs since",
    );
    expect(text({ machines, machine: "aaaaaaaa" }).body).toContain(
      "in the projects on MacBook Pro since",
    );
    expect(text({ machines, machine: "local" }).body).toContain("in your local projects since");
    const never = text({ machines, machine: "aaaaaaaa", earlier: null });
    expect(never.title).toBe("No agent usage yet");
    expect(never.body).toContain("after an agent runs in the projects on MacBook Pro.");
  });
});
