import { describe, expect, it } from "vitest";
import type { ScheduledPrompt } from "../store/sendLater";
import { promptStatus, queueHeading, whenDoneCopy } from "./status";

const NOW = new Date(2026, 9, 26, 14, 30).getTime();

function prompt(over: Partial<ScheduledPrompt>): ScheduledPrompt {
  return {
    id: "a",
    projectName: "saas-app",
    historyKey: "k",
    terminalLabel: "Claude",
    agent: "claude",
    text: "add a changelog page",
    images: {},
    dueAt: NOW - 60_000,
    createdAt: NOW - 60_000,
    state: "due",
    kind: "done",
    force: false,
    ...over,
  };
}

describe("promptStatus for a prompt queued until the agent is done", () => {
  it("says it goes next, when the agent finishes", () => {
    const status = promptStatus(prompt({}), "busy", NOW);
    expect(status.tone).toBe("waiting");
    expect(status.title).toBe("Next, when Claude finishes");
    expect(status.detail).toMatch(/^queued /);
  });

  it("names the command for a plain shell", () => {
    const status = promptStatus(prompt({ agent: "", terminalLabel: "Terminal 1" }), undefined, NOW);
    expect(status.title).toBe("Next, when the command in Terminal 1 finishes");
  });

  it("says it's paused after a problem, and how to send it anyway", () => {
    const status = promptStatus(prompt({}), "problem", NOW);
    expect(status.title).toBe("Paused · Claude hit a problem");
    expect(status.detail).toBe("Send now sends it anyway");
  });

  it("keeps the shared waits: a question and a closed tab", () => {
    expect(promptStatus(prompt({}), "asking", NOW).title).toBe("Waiting for your answer in Claude");
    expect(promptStatus(prompt({}), "away", NOW).title).toBe("Waiting for Claude to open");
  });

  it("explains a miss without a time it was due", () => {
    expect(promptStatus(prompt({ state: "missed" }), undefined, NOW).title).toBe(
      "Missed · lpm closed before Claude finished",
    );
  });

  it("leaves timed prompts worded as before", () => {
    const status = promptStatus(prompt({ kind: "time" }), "busy", NOW);
    expect(status.title).toBe("Waiting for Claude to finish");
    expect(status.detail).toMatch(/sends when it's ready$/);
  });
});

describe("promptStatus for a prompt waiting on another tab", () => {
  const after = { projectName: "saas-app", historyKey: "k2", label: "builder" };

  it("names the tab it waits on", () => {
    expect(promptStatus(prompt({ after }), "after", NOW).title).toBe("Next, when builder finishes");
    expect(promptStatus(prompt({ after }), undefined, NOW).title).toBe("Next, when builder finishes");
  });

  it("counts the tabs it still waits for, and names the last one", () => {
    const [tests, billing] = ["API tests", "Billing page"].map((label) => ({ projectName: "saas-app", historyKey: label, label }));
    const several = prompt({ after: { ...after, also: [tests, billing] } });
    expect(promptStatus(several, undefined, NOW).title).toBe("Next, when 3 tabs finish");
    expect(promptStatus(several, "after", NOW, [tests, billing]).title).toBe("Next, when 2 tabs finish");
    expect(promptStatus(several, "after", NOW, [billing]).title).toBe("Next, when Billing page finishes");
    expect(promptStatus(several, "gone", NOW, [billing, tests]).title).toBe("Paused · Billing page was closed");
    expect(promptStatus(several, "busy", NOW, []).title).toBe("Next, when Claude finishes");
    expect(promptStatus({ ...several, state: "missed" }, undefined, NOW).title).toBe("Missed · lpm closed before 3 tabs finished");
    expect(whenDoneCopy("claude", "Claude", several.after)).toEqual({
      queued: "Sends when 3 tabs finish",
      hint: "Waits for 3 tabs to finish, then sends",
    });
  });

  it("says when that tab hit a problem or was closed", () => {
    expect(promptStatus(prompt({ after }), "problem", NOW).title).toBe("Paused · builder hit a problem");
    const gone = promptStatus(prompt({ after }), "gone", NOW);
    expect(gone.title).toBe("Paused · builder was closed");
    expect(gone.detail).toBe("Send now sends it anyway");
  });

  it("names it when lpm closed first", () => {
    expect(promptStatus(prompt({ after, state: "missed" }), undefined, NOW).title).toBe("Missed · lpm closed before builder finished");
  });
});

describe("queueHeading", () => {
  const queue = [prompt({ id: "a" }), prompt({ id: "b" })];

  it("counts what waits for the agent's turn", () => {
    expect(queueHeading(queue, { a: "busy" }, "Claude")).toEqual({ text: "2 queued for when Claude is done", paused: false });
    expect(queueHeading(queue, { a: "settling" }, "").text).toBe("2 queued for when the agent is done");
  });

  it("says when no agent is there to take them", () => {
    expect(queueHeading([queue[0]], { a: "starting" }, "Claude")).toEqual({
      text: "1 queued · Waiting for Claude to start",
      paused: true,
    });
  });

  it("says why the first one isn't going out", () => {
    expect(queueHeading(queue, { a: "problem", b: "busy" }, "Checkout")).toEqual({
      text: "2 queued · Paused · Checkout hit a problem · Send now sends it anyway",
      paused: true,
    });
    expect(queueHeading([{ ...queue[0], paused: true }, queue[1]], { a: "busy" }, "Claude")).toEqual({
      text: "2 queued · Paused · You stopped Claude",
      paused: true,
      resumable: true,
    });
    expect(queueHeading([queue[0]], { a: "asking" }, "Claude").text).toBe("1 queued · Waiting for your answer in Claude");
  });
});
