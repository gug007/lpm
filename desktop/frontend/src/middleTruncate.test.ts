import { describe, expect, it } from "vitest";
import { middleTruncate, middleTruncatePath } from "./middleTruncate";

describe("middleTruncate", () => {
  it("keeps a name that fits", () => {
    expect(middleTruncate("feat/billing-flow", 19)).toBe("feat/billing-flow");
  });

  it("keeps both ends of a long name", () => {
    const out = middleTruncate("exp/data-pipeline-v3", 19);
    expect([...out]).toHaveLength(19);
    expect(out.startsWith("exp/data")).toBe(true);
    expect(out.endsWith("eline-v3")).toBe(true);
    expect(out).toContain("…");
  });
});

describe("middleTruncatePath", () => {
  it("cuts the folders and keeps the file's name", () => {
    expect(middleTruncatePath("src/lib/billing.ts", 33)).toBe("src/lib/billing.ts");
    const out = middleTruncatePath("src/components/settings/billing/PlanCard.tsx", 33);
    expect([...out]).toHaveLength(33);
    expect(out).toBe("src/components/sett…/PlanCard.tsx");
  });

  it("cuts a name too long to fit in its middle", () => {
    const out = middleTruncatePath("db/20261225_add_stripe_webhook_signature_checks.sql", 33);
    expect([...out]).toHaveLength(33);
    expect(out.startsWith("20261225")).toBe(true);
    expect(out.endsWith("checks.sql")).toBe(true);
  });
});
