import { describe, expect, it } from "vitest";
import {
  normalizeWorkStatusShortcuts,
  removeWorkStatusShortcut,
  renameWorkStatusShortcut,
  setWorkStatusShortcut,
  workStatusShortcutCombos,
} from "./workStatusShortcuts";

describe("normalizeWorkStatusShortcuts", () => {
  it("keeps parseable combos in canonical form and drops the rest", () => {
    expect(
      normalizeWorkStatusShortcuts({
        done: "alt+cmd+3",
        blocked: "b",
        "custom:QA": 7,
        in_progress: "cmd+alt+1",
      }),
    ).toEqual({ done: "cmd+alt+3", in_progress: "cmd+alt+1" });
    expect(normalizeWorkStatusShortcuts(null)).toEqual({});
    expect(normalizeWorkStatusShortcuts(["cmd+1"])).toEqual({});
  });
});

describe("setWorkStatusShortcut", () => {
  it("sets, replaces and clears one status's keys", () => {
    expect(setWorkStatusShortcut({}, "done", "cmd+alt+3")).toEqual({ done: "cmd+alt+3" });
    expect(setWorkStatusShortcut({ done: "cmd+alt+3" }, "done", "cmd+alt+4")).toEqual({ done: "cmd+alt+4" });
    expect(setWorkStatusShortcut({ done: "cmd+alt+3", blocked: "cmd+alt+2" }, "done", null)).toEqual({
      blocked: "cmd+alt+2",
    });
  });
});

describe("renameWorkStatusShortcut", () => {
  it("moves the keys to the new name", () => {
    expect(renameWorkStatusShortcut({ "custom:QA": "cmd+alt+5", done: "cmd+alt+3" }, "QA", " Testing ")).toEqual({
      done: "cmd+alt+3",
      "custom:Testing": "cmd+alt+5",
    });
  });

  it("is unchanged when the status had no keys", () => {
    expect(renameWorkStatusShortcut({ done: "cmd+alt+3" }, "QA", "Testing")).toBeUndefined();
  });
});

describe("removeWorkStatusShortcut", () => {
  it("drops the removed status's keys", () => {
    expect(removeWorkStatusShortcut({ "custom:QA": "cmd+alt+5", done: "cmd+alt+3" }, "QA")).toEqual({
      done: "cmd+alt+3",
    });
    expect(removeWorkStatusShortcut({ done: "cmd+alt+3" }, "QA")).toBeUndefined();
  });
});

describe("workStatusShortcutCombos", () => {
  it("lists every combo but the one being recorded", () => {
    const map = { done: "cmd+alt+3", blocked: "cmd+alt+2" };
    expect(workStatusShortcutCombos(map)).toEqual(new Set(["cmd+alt+3", "cmd+alt+2"]));
    expect(workStatusShortcutCombos(map, "done")).toEqual(new Set(["cmd+alt+2"]));
    expect(workStatusShortcutCombos(undefined)).toEqual(new Set());
  });
});
