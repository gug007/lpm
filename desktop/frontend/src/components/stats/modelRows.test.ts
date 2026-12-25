import { describe, expect, it } from "vitest";
import type { UsageBreakdown } from "../../types";
import { modelRows, usageModelName } from "./modelRows";
import { estimateTotalCost } from "./statsCost";
import { tokens } from "./statsFixtures";

const used = (
  key: string,
  total: number,
  provider = "claude",
  extra: Partial<UsageBreakdown> = {},
): UsageBreakdown => ({ key, label: key, sessions: 1, tokens: tokens(total), provider, ...extra });

describe("usageModelName", () => {
  it("names models as people know them", () => {
    expect(usageModelName("claude-fable-5-2")).toBe("Fable 5.2");
    expect(usageModelName("claude-haiku-4-5-20251001")).toBe("Haiku 4.5");
    expect(usageModelName("claude-opus-4@20250514")).toBe("Opus 4");
    expect(usageModelName("claude-3-5-sonnet-20241022")).toBe("Sonnet 3.5");
    expect(usageModelName("claude-3-opus-20240229")).toBe("Opus 3");
    expect(usageModelName("gpt-5.6-sol")).toBe("GPT-5.6 Sol");
    expect(usageModelName("gpt-5-2025-08-07")).toBe("GPT-5");
    expect(usageModelName("gpt-5.1-codex-max")).toBe("GPT-5.1 Codex Max");
  });

  it("keeps an id it can't read", () => {
    for (const id of ["glm-4.6", "o3", "Unknown model", "Multiple models"]) {
      expect(usageModelName(id)).toBe(id);
    }
  });
});

describe("modelRows", () => {
  it("adds up a model's dated and fast usage, each part at its own price", () => {
    const models = [
      used("claude-haiku-4-5-20251001", 1_000_000),
      used("claude-haiku-4-5", 2_000_000),
      used("claude-haiku-4-5", 1_000_000, "claude", { fast: true }),
    ];
    const rows = modelRows(models);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Haiku 4.5", tokens: 4_000_000, share: 1 });
    expect(rows[0].ids).toEqual(["claude-haiku-4-5-20251001", "claude-haiku-4-5"]);
    expect(rows[0].cost).toBeCloseTo(estimateTotalCost(models), 6);
  });

  it("puts the model that cost the most first, whatever its share", () => {
    const rows = modelRows([
      used("claude-haiku-4-5", 6_000_000),
      used("claude-fable-5", 3_000_000),
      used("gpt-5.6-sol", 1_000_000, "codex"),
    ]);
    expect(rows.map((row) => row.name)).toEqual(["Fable 5", "Haiku 4.5", "GPT-5.6 Sol"]);
    expect(rows.map((row) => row.share)).toEqual([0.3, 0.6, 0.1]);
  });

  it("has no cost for a model without a price", () => {
    const [row] = modelRows([used("glm-4.6", 1_000_000)]);
    expect(row).toMatchObject({ name: "glm-4.6", cost: null, share: 1 });
  });

  it("leaves out a model that used nothing", () => {
    expect(modelRows([used("claude-fable-5", 0)])).toEqual([]);
  });
});
