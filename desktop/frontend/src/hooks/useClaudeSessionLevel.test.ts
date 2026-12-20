import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../bridge/commands", () => ({ ClaudeSessionState: vi.fn() }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: vi.fn(() => () => {}) }));
vi.mock("../components/InteractivePane", () => ({
  captureInteractivePaneLog: vi.fn(() => ""),
  interactivePaneOutputAt: vi.fn(() => 0),
}));

import { applySessionReading } from "./useClaudeSessionLevel";
import {
  agentModelEffortAt,
  agentModelModelAt,
  agentModelName,
  agentModelPick,
  mergeAgentModelPick,
  useAgentModelPicks,
} from "../store/agentModelPicks";

const noUltracode = () => false;

beforeEach(() => useAgentModelPicks.setState({ byTerminal: {}, effortAt: {}, modelAt: {}, names: {} }));

describe("applySessionReading", () => {
  // The reported bug: after a restart the pane says nothing, and this is all
  // there is to go on.
  it("fills a blank button from the session's reading", () => {
    applySessionReading("t1", { model: "claude-fable-5-2", effort: "xhigh", at: 100, modelAt: 90 }, noUltracode);
    expect(agentModelPick("t1")).toEqual({ model: "fable", effort: "xhigh" });
    expect(agentModelName("t1", "fable")).toBe("Fable 5.2");
    expect(agentModelEffortAt("t1")).toBe(100);
    expect(agentModelModelAt("t1")).toBe(90);
  });

  it("can't undo a newer pick with an older reading", () => {
    // Switched to Opus from the menu; the transcript's last reply ran on Fable.
    mergeAgentModelPick("t1", { model: "opus", effort: "max" }, 500);
    applySessionReading("t1", { model: "claude-fable-5-2", effort: "xhigh", at: 400, modelAt: 400 }, noUltracode);
    expect(agentModelPick("t1")).toEqual({ model: "opus", effort: "max" });
    expect(agentModelName("t1", "opus")).toBe("");
  });

  it("takes each half on its own stamp", () => {
    mergeAgentModelPick("t1", { model: "opus", effort: "max" }, 500);
    applySessionReading("t1", { model: "claude-fable-5-2", effort: "high", at: 400, modelAt: 600 }, noUltracode);
    expect(agentModelPick("t1")).toEqual({ model: "fable", effort: "max" });
    expect(agentModelEffortAt("t1")).toBe(500);
    expect(agentModelModelAt("t1")).toBe(600);
  });

  it("names the model it takes, including a re-read of the same family", () => {
    applySessionReading("t1", { model: "claude-opus-5-5", effort: "", at: null, modelAt: 10 }, noUltracode);
    expect(agentModelName("t1", "opus")).toBe("Opus 5.5");
    applySessionReading("t1", { model: "claude-opus-4-7", effort: "", at: null, modelAt: 20 }, noUltracode);
    expect(agentModelName("t1", "opus")).toBe("Opus 4.7");
  });

  it("keeps ultracode while the pane still labels it, at any level", () => {
    applySessionReading("t1", { model: "claude-fable-5-2", effort: "xhigh", at: 100, modelAt: 100 }, () => true);
    expect(agentModelPick("t1").effort).toBe("ultracode");
    applySessionReading("t1", { model: "claude-fable-5-2", effort: "medium", at: 200, modelAt: 200 }, () => true);
    expect(agentModelPick("t1").effort).toBe("ultracode");
    applySessionReading("t1", { model: "claude-fable-5-2", effort: "medium", at: 300, modelAt: 300 }, noUltracode);
    expect(agentModelPick("t1").effort).toBe("medium");
  });

  it("reads a reply from an app that stamps only the level", () => {
    applySessionReading("t1", { model: "claude-fable-5-2", effort: "high", at: 300 }, noUltracode);
    expect(agentModelPick("t1")).toEqual({ model: "fable", effort: "high" });
    expect(agentModelModelAt("t1")).toBe(300);
  });

  it("ignores a model outside the families lpm pins", () => {
    applySessionReading("t1", { model: "<synthetic>", effort: "", at: null, modelAt: 10 }, noUltracode);
    expect(agentModelPick("t1")).toEqual({ model: "", effort: "" });
  });
});
