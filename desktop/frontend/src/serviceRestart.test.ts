import { describe, expect, it } from "vitest";
import { restartingText, restartStateKey } from "./serviceRestart";

const restarting = { at: 10_000, wait: 4, try: 2, of: 5 };

describe("restartingText", () => {
  it("counts down to the next try", () => {
    expect(restartingText(restarting, 6_000)).toBe("Starting again in 4 s, try 2 of 5");
    expect(restartingText(restarting, 9_200)).toBe("Starting again in 1 s, try 2 of 5");
    expect(restartingText(restarting, 10_000)).toBe("Starting again, try 2 of 5");
  });

  it("never counts from more than the wait when the other computer's clock is ahead", () => {
    expect(restartingText(restarting, -60_000)).toBe("Starting again in 4 s, try 2 of 5");
  });
});

describe("restartStateKey", () => {
  it("changes with each try and when lpm gives up", () => {
    const key = (extra: object) => restartStateKey([{ name: "web", ...extra }]);
    const keys = [key({}), key({ restarting }), key({ restarting: { ...restarting, at: 20_000 } }), key({ gaveUpAfter: 5 })];
    expect(new Set(keys).size).toBe(4);
  });
});
