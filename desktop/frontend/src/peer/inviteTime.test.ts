import { expect, it } from "vitest";
import { runsOutIn } from "./inviteTime";

it("says how long an invite still works", () => {
  const at = (ms: number) => runsOutIn(1_000_000 + ms, 1_000_000);
  expect(at(600_000)).toBe("Runs out in 10 minutes");
  expect(at(540_001)).toBe("Runs out in 10 minutes");
  expect(at(120_000)).toBe("Runs out in 2 minutes");
  expect(at(20_000)).toBe("Runs out in a minute");
  expect(at(-5_000)).toBe("Runs out in a minute");
  expect(at(23.5 * 3_600_000)).toBe("Runs out in 23 hours");
  expect(at(3_600_000)).toBe("Runs out in 1 hour");
});
