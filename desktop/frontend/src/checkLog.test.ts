import { describe, expect, it } from "vitest";
import { hasReadableLog, isFailureLine } from "./checkLog";
import type { PrCheck } from "./types";

const check = (state: PrCheck["state"], url: string): PrCheck => ({ name: "test", workflow: "CI", state, url });

describe("hasReadableLog", () => {
  it("reads a failed GitHub Actions job or GitLab job", () => {
    expect(hasReadableLog(check("fail", "https://github.com/o/r/actions/runs/7001/job/42"))).toBe(true);
    expect(hasReadableLog(check("fail", "https://gitlab.com/o/r/-/jobs/88"))).toBe(true);
  });

  it("leaves other checks to open their own page", () => {
    expect(hasReadableLog(check("fail", "https://vercel.com/o/r/deployments/1"))).toBe(false);
    expect(hasReadableLog(check("pass", "https://github.com/o/r/actions/runs/7001/job/42"))).toBe(false);
  });
});

describe("isFailureLine", () => {
  it("marks the lines that say what went wrong", () => {
    expect(isFailureLine("Error: Process completed with exit code 1.")).toBe(true);
    expect(isFailureLine("FAIL src/cart.test.ts")).toBe(true);
    expect(isFailureLine("  ✕ adds tax to the total (4 ms)")).toBe(true);
  });

  it("leaves ordinary output alone", () => {
    expect(isFailureLine("  Expected: 41.98")).toBe(false);
    expect(isFailureLine("Tests: 1 failed, 48 passed")).toBe(false);
  });
});
