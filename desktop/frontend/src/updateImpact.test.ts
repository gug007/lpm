import { describe, expect, it } from "vitest";
import type { ProjectInfo } from "./types";
import {
  NO_IMPACT,
  canWaitFor,
  normalizeImpact,
  nowHint,
  reviewTitle,
  updateVerdict,
  verdictAction,
  verdictLine,
  waitHint,
  withActionLabels,
  type UpdateImpact,
} from "./updateImpact";

const impact = (over: Partial<UpdateImpact>): UpdateImpact => ({ ...NO_IMPACT, ...over });
const stop = (name: string, agents: number, terminals = 0) => ({ project: name, name, agents, terminals });
const wait = (name: string, action: string) => ({ project: name, name, action });

describe("updateImpact", () => {
  it("is calm when nothing runs, and says nothing", () => {
    expect(updateVerdict(NO_IMPACT)).toBe("calm");
    expect(verdictLine(NO_IMPACT)).toBe("");
    expect(verdictAction("calm")).toBe("Update");
  });

  it("is safe when every busy agent carries on", () => {
    const kept = impact({ keeps: 1 });
    expect(updateVerdict(kept)).toBe("safe");
    expect(verdictLine(kept)).toBe("Safe now · 1 agent keeps running");
    expect(verdictAction("safe")).toBe("Update");
  });

  it("waits for an action, which the restart would stop", () => {
    const running = impact({ keeps: 2, waits: [wait("web", "Run Tests")] });
    expect(updateVerdict(running)).toBe("waits");
    expect(verdictLine(running)).toBe("Waits for Run Tests · then installs");
    expect(verdictAction("waits")).toBe("Update after");
    expect(reviewTitle(running)).toBe("Run Tests is still running");
    expect(verdictLine(impact({ waits: [wait("web", "a"), wait("api", "b")] }))).toBe(
      "Waits for 2 actions · then installs",
    );
  });

  it("puts what would stop first, naming the place", () => {
    const stopping = impact({ keeps: 3, stops: [stop("auth-service", 1, 1)], waits: [wait("web", "Run Tests")] });
    expect(updateVerdict(stopping)).toBe("stops");
    expect(verdictLine(stopping)).toBe("1 agent and 1 terminal would stop · auth-service");
    expect(verdictAction("stops")).toBe("Review");
    expect(reviewTitle(stopping)).toBe("Updating now stops 1 agent and 1 terminal");
    expect(verdictLine(impact({ stops: [stop("a", 2), stop("b", 1)] }))).toBe("3 agents would stop · 2 projects");
  });

  it("can wait for agents and actions, but not for an editor left open", () => {
    expect(canWaitFor(impact({ stops: [stop("api", 1)] }))).toBe(true);
    expect(canWaitFor(impact({ waits: [wait("web", "test")] }))).toBe(true);
    expect(canWaitFor(impact({ stops: [stop("api", 0, 2)] }))).toBe(false);
  });

  it("hints what each Settings choice does", () => {
    const stopping = impact({ keeps: 1, stops: [stop("api", 1)], waits: [wait("web", "Run Tests")] });
    expect(waitHint(stopping)).toBe("Waits for 1 agent in api, Run Tests");
    expect(nowHint(stopping)).toBe("Stops 1 agent in api");
    expect(waitHint(impact({ keeps: 2 }))).toBe("Agents keep running through it, so it starts now");
    expect(nowHint(impact({ keeps: 2 }))).toBe("Restarts lpm; 2 agents keep running");
    expect(nowHint(NO_IMPACT)).toBe("Restarts lpm right away");
  });

  it("reads a partial answer as nothing running", () => {
    expect(normalizeImpact({})).toEqual(NO_IMPACT);
    expect(normalizeImpact(null)).toEqual(NO_IMPACT);
    expect(normalizeImpact({ keeps: 2, hosting: false })).toEqual({ ...NO_IMPACT, keeps: 2, hosting: false });
  });

  it("shows each action by its button's name, without the readings its label adds", () => {
    const projects = [
      {
        name: "web",
        actions: [
          { name: "test", label: "Run Tests" },
          { name: "ship", children: [{ name: "release", label: "Release · v0.7.68 · 20h ago", emoji: "🚀" }] },
        ],
      },
    ] as unknown as ProjectInfo[];
    const waits = [wait("web", "test"), wait("web", "release"), wait("web", "deploy")];
    const labelled = withActionLabels(impact({ waits }), projects);
    expect(labelled.waits.map((w) => w.action)).toEqual(["Run Tests", "🚀 Release", "deploy"]);
  });
});
