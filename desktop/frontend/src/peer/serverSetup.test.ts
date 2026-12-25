import { describe, expect, it } from "vitest";
import {
  applyProgress,
  downloadDetail,
  downloadPercent,
  failActive,
  failureOf,
  initialSteps,
  stepTitle,
  type SetupProgress,
  type StepView,
} from "./serverSetup";

const p = (over: Partial<SetupProgress> & Pick<SetupProgress, "step" | "state">): SetupProgress => ({
  id: "x",
  ...over,
});

function play(...events: SetupProgress[]): StepView[] {
  return events.reduce(applyProgress, initialSteps());
}

const state = (steps: StepView[]) => steps.map((s) => `${s.step}:${s.state}`).join(" ");

describe("server setup steps", () => {
  it("follows the setup through its steps", () => {
    const steps = play(
      p({ step: "reach", state: "active" }),
      p({ step: "reach", state: "done" }),
      p({ step: "check", state: "active" }),
      p({ step: "check", state: "done", detail: "Ubuntu 24.04.1 LTS · x86-64" }),
      p({ step: "download", state: "skipped", detail: "Already there" }),
      p({ step: "install", state: "skipped", detail: "Already there" }),
      p({ step: "pair", state: "active" }),
    );
    expect(state(steps)).toBe(
      "reach:done check:done download:skipped install:skipped pair:active ready:todo",
    );
    expect(steps[1].detail).toBe("Ubuntu 24.04.1 LTS · x86-64");
  });

  it("settles a step left spinning when a later one starts", () => {
    const steps = play(p({ step: "download", state: "active" }), p({ step: "install", state: "active" }));
    expect(steps[2].state).toBe("done");
  });

  it("keeps a finished step finished when a run after an answer goes over it again", () => {
    const steps = play(
      p({ step: "reach", state: "done", detail: "Signed in with your password" }),
      p({ step: "check", state: "active" }),
      p({ step: "reach", state: "active" }),
    );
    expect(state(steps)).toBe("reach:done check:active download:todo install:todo pair:todo ready:todo");
    expect(steps[0].detail).toBe("Signed in with your password");
  });

  it("keeps an install phase until the next one replaces it", () => {
    const steps = play(
      p({ step: "install", state: "active", detail: "Copying lpm into place" }),
      p({ step: "install", state: "active" }),
    );
    expect(steps[3].detail).toBe("Copying lpm into place");
  });

  it("marks the step that was running when the setup failed", () => {
    const steps = failActive(play(p({ step: "reach", state: "done" }), p({ step: "check", state: "active" })));
    expect(state(steps)).toBe("reach:done check:failed download:todo install:todo pair:todo ready:todo");
  });

  it("boxes an error only when it is a command's output", () => {
    expect(failureOf("No route to host\n", "build-box")).toEqual({ words: "No route to host" });
    expect(failureOf("one\ntwo", "build-box")).toEqual({
      words: "Setting up build-box stopped. The last lines:",
      output: "one\ntwo",
    });
  });

  it("names the server in the first step", () => {
    const steps = initialSteps();
    expect(stepTitle(steps[0], "build-box")).toBe("Reach build-box");
    expect(stepTitle({ ...steps[0], state: "active" }, "build-box")).toBe("Reaching build-box");
    expect(stepTitle({ ...steps[0], state: "done" }, "build-box")).toBe("Reached build-box");
  });

  it("shows how much of the download has arrived", () => {
    const [view] = play(p({ step: "download", state: "active", bytes: 12 * 1024 * 1024, total: 37 * 1024 * 1024 })).slice(2);
    expect(downloadDetail(view)).toBe("12 of 37 MB");
    expect(downloadPercent(view)).toBe(32);

    const unknownSize = { ...view, total: undefined };
    expect(downloadDetail(unknownSize)).toBe("12 MB");
    expect(downloadPercent(unknownSize)).toBeNull();

    const early = { ...view, bytes: 512 * 1024 };
    expect(downloadDetail(early)).toBe("512 KB of 37 MB");
  });
});
