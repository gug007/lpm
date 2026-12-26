import { describe, expect, it } from "vitest";
import { answerSendLabel } from "./answerKind";

describe("answerSendLabel", () => {
  it("names a video's quality when it isn't the normal one", () => {
    expect(answerSendLabel("video", "low")).toBe("Send for a video · Low");
    expect(answerSendLabel("video", "normal")).toBe("Send for a video");
    expect(answerSendLabel("video")).toBe("Send for a video");
    expect(answerSendLabel("image", "high")).toBe("Send for an image");
  });
});
