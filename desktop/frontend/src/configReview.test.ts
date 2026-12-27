import { describe, expect, it } from "vitest";
import { holdsConfig, lineDiffStats } from "./configReview";

const CURRENT = `name: shop
root: ~/shop
services:
  web: npm run dev
  worker: npm run worker
actions:
  deploy-staging:
    cmd: ./deploy.sh staging
    confirm: true
  # Fills the dev database.
  seed: npm run seed
  test: npm test
`;

describe("holdsConfig", () => {
  it("counts anything past the project's identity", () => {
    expect(holdsConfig(CURRENT)).toBe(true);
    expect(holdsConfig("name: shop\nroot: ~/shop\n")).toBe(false);
    expect(holdsConfig("")).toBe(false);
    expect(holdsConfig("# just a comment\n")).toBe(false);
    expect(holdsConfig("profiles:\n  dev: [web]\n")).toBe(true);
  });

  it("counts text that isn't YAML, which would be lost too", () => {
    expect(holdsConfig("actions: [")).toBe(true);
  });
});

describe("lineDiffStats", () => {
  it("counts the lines added and removed", () => {
    expect(lineDiffStats("a\nb\nc\n", "a\nx\nc\nd\n")).toEqual({ added: 2, removed: 1 });
    expect(lineDiffStats("", "a\nb\n")).toEqual({ added: 2, removed: 0 });
    expect(lineDiffStats("a\nb", "")).toEqual({ added: 0, removed: 2 });
    expect(lineDiffStats("same\n", "same\n")).toEqual({ added: 0, removed: 0 });
  });

  it("finds a moved block as one removal and one addition", () => {
    expect(lineDiffStats("a\nb\nc\nd\n", "b\nc\nd\na\n")).toEqual({ added: 1, removed: 1 });
  });
});
