import { describe, expect, it } from "vitest";
import { joinNotes, restartStoppedWork, restartSummary } from "./updateNote";

describe("restartSummary", () => {
  it("says what kept running and what stopped", () => {
    expect(restartSummary({ kept: 3, stopped: 1, ended: 1, actions: 2 })).toBe(
      "3 agents kept running · 1 agent stopped mid-task · 1 terminal ended · 2 actions stopped",
    );
  });

  it("says nothing when nothing was running, or the restart wasn't this lpm's", () => {
    expect(restartSummary({ kept: 0, stopped: 0, ended: 0, actions: 0 })).toBe("");
    expect(restartSummary(undefined)).toBe("");
  });
});

describe("restartStoppedWork", () => {
  it("counts anything that ended, not what kept running", () => {
    expect(restartStoppedWork({ kept: 3, stopped: 0, ended: 0, actions: 0 })).toBe(false);
    expect(restartStoppedWork({ kept: 0, stopped: 1, ended: 0, actions: 0 })).toBe(true);
    expect(restartStoppedWork({ kept: 0, stopped: 0, ended: 1, actions: 0 })).toBe(true);
    expect(restartStoppedWork({ kept: 0, stopped: 0, ended: 0, actions: 1 })).toBe(true);
    expect(restartStoppedWork(undefined)).toBe(false);
  });
});

describe("joinNotes", () => {
  it("leaves a note alone when the one before it was read", () => {
    const note = { from: "2.15.0", to: "2.16.0" };
    expect(joinNotes(null, note)).toBe(note);
  });

  it("tells two updates nobody read about as one, with all that stopped", () => {
    expect(
      joinNotes(
        { from: "2.14.0", to: "2.15.0", restart: { kept: 4, stopped: 1, ended: 0, actions: 1 } },
        { from: "2.15.0", to: "2.16.1", restart: { kept: 2, stopped: 0, ended: 1, actions: 0 } },
      ),
    ).toEqual({ from: "2.14.0", to: "2.16.1", restart: { kept: 2, stopped: 1, ended: 1, actions: 1 } });
  });

  it("counts what stopped once when the same update is told again", () => {
    const unread = { from: "2.14.0", to: "2.16.1", restart: { kept: 2, stopped: 1, ended: 0, actions: 1 } };
    expect(joinNotes(unread, { ...unread })).toEqual(unread);
  });

  it("doesn't say lpm moved from a version to itself after going back", () => {
    const back = { from: "2.17.0", to: "2.16.1" };
    expect(joinNotes({ from: "2.16.1", to: "2.17.0" }, back)).toBe(back);
  });
});
