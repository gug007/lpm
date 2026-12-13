import { describe, expect, it } from "vitest";
import { gallerySummary } from "./galleryCopy";

const counts = { all: 203, image: 0, video: 203 };

describe("gallerySummary", () => {
  it("names how many projects made something", () => {
    expect(gallerySummary(counts, 2)).toBe("Everything your agents have made: 203 items across 2 projects.");
  });

  it("leaves projects out when nothing was made in one", () => {
    expect(gallerySummary(counts, 0)).toBe("Everything your agents have made: 203 items.");
  });
});
