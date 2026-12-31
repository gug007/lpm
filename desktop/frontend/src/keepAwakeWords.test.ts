import { describe, expect, it } from "vitest";
import { keepAwakeStatus, type KeepAwakeState } from "./keepAwake";
import { KEEP_AWAKE_OFF } from "./keepAwake.fixtures";
import { keepAwakeHeadsUp, keepAwakeLine, keepAwakeSummary, offDetail } from "./keepAwakeWords";

const with_ = (patch: Partial<KeepAwakeState>): KeepAwakeState => ({ ...KEEP_AWAKE_OFF, ...patch });

describe("keepAwakeLine", () => {
  const now = new Date(2026, 10, 2, 14, 0).getTime();

  it("tells what holds and for how long", () => {
    expect(keepAwakeLine(with_({}), null, now)).toBe("Sleeps on its usual schedule.");
    expect(keepAwakeLine(with_({ mode: "agents", agents: 2, active: true }), null, now)).toBe(
      "2 agents working. Stays awake 5 min after the last one finishes.",
    );
    expect(keepAwakeLine(with_({ mode: "agents", agents: 1, active: true, tailMinutes: 0 }), null, now)).toBe(
      "1 agent working. Can sleep as soon as the last one finishes.",
    );
    expect(keepAwakeLine(with_({ mode: "agents", active: true }), 125_000, now)).toBe(
      "Agents finished. Can sleep in 2:05 unless another one starts.",
    );
    expect(keepAwakeLine(with_({ mode: "agents" }), null, now)).toBe(
      "No agent is working. Stays awake when the next one starts.",
    );
    expect(keepAwakeLine(with_({ mode: "always", active: true }), null, now)).toBe("Awake until you turn it off.");
  });

  it("names the day when a set time ends on another one", () => {
    const line = keepAwakeLine(with_({ mode: "timed", active: true }), 12 * 3_600_000, now);
    expect(line).toMatch(/^Awake until Tomorrow .+ · 12 h left\.$/);
  });

  it("names the end of a set time", () => {
    const line = keepAwakeLine(with_({ mode: "timed", active: true }), 90 * 60_000, now);
    expect(line).toMatch(/^Awake until .+ · 1 h 30 min left\.$/);
    expect(line).toContain(new Date(now + 90 * 60_000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
  });

  it("says when it goes back to agents, sleeps after them, or one waits", () => {
    expect(keepAwakeLine(with_({ mode: "timed", active: true, agentsAfter: true }), 90 * 60_000, now)).toMatch(
      / · 1 h 30 min left, then while agents work\.$/,
    );
    const two = { mode: "agents", agents: 2, active: true, sleepAfter: true } as const;
    expect(keepAwakeLine(with_(two), null, now)).toBe(
      "2 agents working. Stays awake 5 min after the last one finishes, then goes to sleep.",
    );
    expect(keepAwakeLine(with_({ ...two, tailMinutes: 0 }), null, now)).toBe(
      "2 agents working. Goes to sleep as soon as the last one finishes.",
    );
    expect(keepAwakeLine(with_({ ...two, waiting: 1, sleepAfter: false }), null, now)).toBe(
      "1 agent working, 1 waiting for you. Stays awake 5 min after the last one finishes.",
    );
    const left = { mode: "agents", waiting: 1, countWaiting: false } as const;
    expect(keepAwakeLine(with_({ ...left, active: true }), 221_000, now)).toBe(
      "1 agent waits for you. Can sleep in 3:41 unless you answer.",
    );
    expect(keepAwakeLine(with_(left), null, now)).toBe("1 agent waits for you. Stays awake once it works again.");
    expect(keepAwakeLine(with_({ ...left, waiting: 2 }), null, now)).toBe(
      "2 agents wait for you. Stays awake once one works again.",
    );
  });
});

describe("keepAwakeHeadsUp", () => {
  it("names the machine, the minutes left and why", () => {
    expect(keepAwakeHeadsUp("This Mac", { reason: "timed", endsIn: 5 * 60_000, waiting: 1 })).toEqual({
      title: "This Mac can sleep in 5 min",
      description: "The time you set is running out.",
      wait: false,
    });
    expect(keepAwakeHeadsUp("Studio", { reason: "agents", endsIn: 4 * 60_000 + 1 }).title).toBe("Studio can sleep in 5 min");
    expect(keepAwakeHeadsUp("Studio", { reason: "agents" }).description).toBe(
      "Agents finished, and the time after them is running out.",
    );
  });

  it("counts the agents at work, which it offers to wait for", () => {
    expect(keepAwakeHeadsUp("This Mac", { reason: "timed", endsIn: 5 * 60_000, agents: 2 })).toMatchObject({
      description: "The time you set is running out, and 2 agents are still working.",
      wait: true,
    });
    expect(keepAwakeHeadsUp("This Mac", { reason: "timed", agents: 1 }).description).toBe(
      "The time you set is running out, and 1 agent is still working.",
    );
    expect(keepAwakeHeadsUp("This Mac", { reason: "agents", waiting: 1 })).toMatchObject({
      description: "The time after your agents is running out, and 1 agent waits for you.",
      wait: false,
    });
  });
});

describe("keepAwakeSummary", () => {
  const text = (words: ReturnType<typeof keepAwakeSummary>) =>
    words.map((w) => (typeof w === "string" ? w : `*${w.strong}*`)).join("");

  it("says in one short line what holds it and until when", () => {
    const at = new Date(2026, 10, 21, 9, 52).getTime();
    expect(text(keepAwakeSummary(with_({}), null, "this Mac"))).toBe("Sleeps on its usual schedule");
    expect(text(keepAwakeSummary(with_({ mode: "agents" }), null, "this Mac"))).toBe("Turns on when an agent starts");
    expect(text(keepAwakeSummary(with_({ mode: "agents", active: true, agents: 2, tailMinutes: 15 }), null, "this Mac"))).toBe(
      "*2 agents* working · then 15 min more",
    );
    expect(text(keepAwakeSummary(with_({ mode: "agents", active: true, agents: 1, tailMinutes: 0 }), null, "this Mac"))).toBe(
      "*1 agent* working · can sleep when they finish",
    );
    expect(text(keepAwakeSummary(with_({ mode: "agents", active: true }), 724_000, "this Mac"))).toBe(
      "Agents finished · can sleep in *12:04*",
    );
    expect(text(keepAwakeSummary(with_({ mode: "timed", active: true }), 90 * 60_000, "this Mac", at))).toMatch(
      /^Until \*.+\* · 1 h 30 min left$/,
    );
    expect(text(keepAwakeSummary(with_({ mode: "always", active: true }), null, "this Mac"))).toBe(
      "Until you turn it off or quit lpm",
    );
    expect(text(keepAwakeSummary(with_({ mode: "always", power: "battery" }), null, "Studio"))).toContain(
      "On battery, so Studio can sleep.",
    );
  });

  const say = (patch: Partial<KeepAwakeState>, left: number | null = null) =>
    text(keepAwakeSummary(with_(patch), left, "this Mac"));

  it("tells agents that wait from agents at work", () => {
    const agents = { mode: "agents", active: true } as const;
    expect(say({ ...agents, agents: 1, waiting: 1 })).toBe("*1 agent* waits for you · then 5 min more");
    expect(say({ ...agents, agents: 3, waiting: 1 })).toBe("*2 agents* working, *1* waiting for you · then 5 min more");
    expect(say({ ...agents, waiting: 1, countWaiting: false }, 221_000)).toBe(
      "*1 agent* waits for you · can sleep in *3:41*",
    );
    expect(say({ ...agents, agents: 1, waiting: 2, countWaiting: false })).toBe("*1 agent* working · then 5 min more");
    expect(say({ mode: "agents", waiting: 2, countWaiting: false })).toBe("*2 agents* wait for you · can sleep");
  });

  it("says that it goes to sleep, or back to agents", () => {
    const agents = { mode: "agents", active: true, sleepAfter: true } as const;
    expect(say({ ...agents, agents: 2 })).toBe("*2 agents* working · then 5 min more, then sleep");
    expect(say({ ...agents, agents: 2, tailMinutes: 0 })).toBe("*2 agents* working · then sleep");
    expect(say(agents, 60_000)).toBe("Agents finished · goes to sleep in *1:00*");
    expect(say({ mode: "timed", active: true, agentsAfter: true }, 7_200_000)).toMatch(
      /^Until \*.+\* · 2 h left, then while agents work$/,
    );
  });

  it("names what else holds it, and that Off doesn't change that", () => {
    const phones = with_({ reach: "phones" });
    expect(text(keepAwakeSummary(phones, null, "this Mac"))).toBe("Held for *remote control* while it’s plugged in");
    expect(keepAwakeStatus(phones)).toBe("awake");
    expect(offDetail(phones)).toBe("Only remote control keeps it awake");
    expect(offDetail(with_({ reach: "computers" }))).toBe("Only Allow control keeps it awake");
    expect(offDetail(with_({}))).toBe("Sleeps on its usual schedule");

    const shared = { sharing: true, power: "awake" } as const;
    expect(say(shared)).toBe("Held for a *shared tab* while somebody is in it");
    expect(offDetail(with_(shared))).toBe("Only a shared tab keeps it awake");
    expect(keepAwakeStatus(with_({ ...shared, power: "battery" }))).toBe("off");
    expect(say({ ...shared, mode: "agents", active: true, agents: 1 })).toContain("working");
    expect(say({ ...shared, mode: "agents" })).toContain("shared tab");
  });
});
