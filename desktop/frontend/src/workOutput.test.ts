import { expect, it } from "vitest";
import { outputPieces } from "./workOutput";

it("colors what failed and what passed, in as few pieces as that takes", () => {
  const text = ["> vitest run", "", "✓ a.test.ts", "✓ b.test.ts", "✗ c.test.ts", "  expected 1", "", ""].join("\n");
  expect(outputPieces(text)).toEqual([
    { tone: "plain", text: "> vitest run\n" },
    { tone: "passed", text: "✓ a.test.ts\n✓ b.test.ts" },
    { tone: "failed", text: "✗ c.test.ts" },
    { tone: "plain", text: "  expected 1" },
  ]);
  const cargo = outputPieces("test one ... ok\ntest two ... FAILED\ntest result: FAILED");
  expect(cargo.map((p) => p.tone)).toEqual(["passed", "failed", "plain"]);
});
