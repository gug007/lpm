import { describe, expect, it, vi } from "vitest";

vi.mock("../bridge/commands", () => ({}));

import { accountLimit } from "./accountLimit";

const NOW = 1_800_000_000_000;
const inMins = (mins: number) => NOW / 1000 + mins * 60;
const win = (usedPercent: number, mins: number) => ({ usedPercent, resetsAt: mins ? inMins(mins) : 0 });

describe("accountLimit", () => {
  it("says nothing about an account with room", () => {
    expect(accountLimit({ fiveHour: win(89, 60), weekly: win(71, 600) }, NOW)).toBeNull();
    expect(accountLimit({}, NOW)).toBeNull();
  });

  it("names the limit that is close, whichever it is", () => {
    expect(accountLimit({ fiveHour: win(93, 85), weekly: win(71, 3120) }, NOW)).toEqual({
      text: "93% of 5-hour limit, resets in 1h 25m",
      tone: "amber",
    });
    expect(accountLimit({ fiveHour: win(91, 85), weekly: win(97, 120) }, NOW)?.text).toBe(
      "97% of weekly limit, resets in 2h",
    );
  });

  it("goes by the share account switching uses", () => {
    expect(accountLimit({ fiveHour: win(85, 60) }, NOW, 80)?.text).toBe("85% of 5-hour limit, resets in 1h");
  });

  it("puts a limit that was hit before one that is only close", () => {
    expect(accountLimit({ fiveHour: win(100, 105), weekly: win(99, 6000) }, NOW)).toEqual({
      text: "5-hour limit hit, resets in 1h 45m",
      tone: "red",
    });
  });

  it("at both limits, names the one that lasts longer", () => {
    expect(accountLimit({ fiveHour: win(100, 105), weekly: win(100, 3000) }, NOW)?.text).toBe(
      "Weekly limit hit, resets in 2d 2h",
    );
    expect(accountLimit({ fiveHour: win(100, 105), weekly: win(100, 0) }, NOW)?.text).toBe("Weekly limit hit");
  });
});
