import { describe, expect, it } from "vitest";
import { activityText, agentPill, copyActivity } from "./copyActivity";
import type { ProjectInfo, StatusEntry } from "./types";

const NOW = 1_000_000_000_000;
const agent = (key: string, value: string, minutes: number): StatusEntry => ({
  key: `${key}_${minutes}`,
  value,
  priority: 0,
  paneID: `${key}-${minutes}`,
  timestamp: NOW - minutes * 60_000,
  turnStart: NOW - minutes * 60_000,
});
const copy = (statusEntries: StatusEntry[], services: string[] = []) =>
  ({ statusEntries, running: services.length > 0, services: services.map((name) => ({ name })) }) as ProjectInfo;
const said = (project: ProjectInfo) => activityText(copyActivity(project, NOW)!).replaceAll("\u00a0", " ");

describe("what deleting a copy would stop", () => {
  it("is nothing once its agents are done and nothing runs", () => {
    expect(copyActivity(copy([agent("claude_code", "Done", 3)]), NOW)).toBeNull();
  });

  it("names the agent and how long it has worked or waited", () => {
    expect(said(copy([agent("claude_code", "Running", 3)]))).toBe(
      "Claude Code has worked here for 3 min. Deleting stops it.",
    );
    expect(said(copy([agent("claude_code", "Running", 0)]))).toBe("Claude Code is working here. Deleting stops it.");
    expect(said(copy([agent("codex", "Waiting", 65)]))).toBe(
      "Codex has waited 1 h 5 min for your answer here. Deleting stops it.",
    );
  });

  it("names every agent and service", () => {
    expect(said(copy([agent("claude_code", "Running", 3), agent("codex", "Waiting", 2)], ["web", "api"]))).toBe(
      "2 agents are at work here: Codex waiting for your answer and Claude Code for 3 min. Its services web and api are running too. Deleting stops them.",
    );
    expect(said(copy([], ["web"]))).toBe("Its service web is running. Deleting stops it.");
  });

  it("labels a row for agents alone", () => {
    const pill = (project: ProjectInfo) => agentPill(copyActivity(project, NOW)!);
    expect(pill(copy([agent("claude_code", "Running", 3)]))).toBe("agent working");
    expect(pill(copy([agent("codex", "Waiting", 2)]))).toBe("agent needs you");
    expect(pill(copy([], ["web"]))).toBeNull();
  });
});
