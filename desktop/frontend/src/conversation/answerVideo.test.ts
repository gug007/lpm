import { describe, expect, it } from "vitest";
import { failedLabel, spentLabel, stepLabel } from "../videoProgress";
import { askAboutMoment, type AnswerVideo } from "./answerVideo";

const video = (extra: Partial<AnswerVideo> = {}): AnswerVideo => ({
  id: "v",
  item: "a",
  depth: "idea",
  stage: "making",
  step: 2,
  startedAt: 0,
  ...extra,
});

describe("an answer's video", () => {
  it("names the step it's on, and the last one past the end", () => {
    expect(stepLabel(video())).toBe("Drawing the scenes");
    expect(stepLabel(video({ step: 9 }))).toBe("Putting it together");
  });

  it("says how long it has been at it in whole minutes", () => {
    expect(spentLabel(0, 59_000)).toBe("just started");
    expect(spentLabel(0, 6 * 60_000 + 5)).toBe("6 min");
  });

  it("says why it stopped, or where it had got to", () => {
    expect(failedLabel(video({ stage: "failed" }))).toBe("It stopped while drawing the scenes");
    expect(failedLabel(video({ stage: "failed", error: "Not logged in" }))).toBe("Not logged in");
  });

  it("asks about a moment with what's said there", () => {
    const lines = [
      { at: 0.3, text: "A coupon is checked twice." },
      { at: 9, text: "You type the code." },
    ];
    expect(askAboutMoment(video({ lines }), 12, "0:12")).toBe("At 0:12 in the video (“You type the code.”): ");
    expect(askAboutMoment(video({ lines }), 0, "0:00")).toBe("At 0:00 in the video: ");
    expect(askAboutMoment(video(), 12, "0:12")).toBe("At 0:12 in the video: ");
  });
});
