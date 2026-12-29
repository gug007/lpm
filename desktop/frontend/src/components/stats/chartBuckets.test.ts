import { describe, expect, it } from "vitest";
import {
  bucketDays,
  bucketHours,
  calendarDays,
  defaultGrain,
  grainChoices,
} from "./chartBuckets";
import { axisLabels, peakIndex, peakLabel } from "./chartAxis";
import { day } from "./statsFixtures";

// 2026-10-24 is a Saturday.
const TODAY = "2026-10-24";

describe("calendarDays", () => {
  it("fills the period's quiet days with zeros", () => {
    const days = calendarDays([day("2026-10-20", [{ project: "a", total: 10 }])], 7, TODAY);
    expect(days.map((d) => d.date)).toEqual([
      "2026-10-18",
      "2026-10-19",
      "2026-10-20",
      "2026-10-21",
      "2026-10-22",
      "2026-10-23",
      "2026-10-24",
    ]);
    expect(days.map((d) => d.totalTokens)).toEqual([0, 0, 10, 0, 0, 0, 0]);
  });

  it("starts all time at the first day with usage", () => {
    const days = calendarDays([day("2026-06-09", [{ project: "a", total: 1 }])], 0, TODAY);
    expect(days[0].date).toBe("2026-06-09");
    expect(days).toHaveLength(138);
  });
});

describe("bucketDays", () => {
  const days = calendarDays(
    [
      day("2026-10-11", [{ project: "a", total: 5 }]),
      day("2026-10-12", [{ project: "a", total: 7 }]),
      day("2026-10-24", [{ project: "b", total: 3, provider: "codex" }]),
    ],
    14,
    TODAY,
  );

  it("groups weeks Monday to Sunday and marks the one holding today", () => {
    const weeks = bucketDays(days, "week", TODAY);
    expect(weeks.map((w) => [w.date, w.end, w.totalTokens, w.partial])).toEqual([
      ["2026-10-11", "2026-10-11", 5, false],
      ["2026-10-12", "2026-10-18", 7, false],
      ["2026-10-19", "2026-10-24", 3, true],
    ]);
    expect(weeks[2].codexTokens).toBe(3);
  });

  it("groups months and keeps each day as its own bar by default", () => {
    expect(bucketDays(days, "month", TODAY)).toHaveLength(1);
    const daily = bucketDays(days, "day", TODAY);
    expect(daily).toHaveLength(14);
    expect(daily[13].partial).toBe(true);
  });

  it("picks weeks past 45 days and offers a choice from four weeks", () => {
    expect(defaultGrain(30)).toBe("day");
    expect(defaultGrain(138)).toBe("week");
    expect(grainChoices(7)).toEqual(["day"]);
    expect(grainChoices(30)).toEqual(["day", "week", "month"]);
  });
});

describe("bucketHours", () => {
  const now = new Date(2026, 9, 24, 15, 40);
  const buckets = bucketHours(
    [
      day("2026-10-24T00", [{ project: "a", total: 5 }]),
      day("2026-10-24T11", [{ project: "a", total: 40 }]),
      day("2026-10-24T15", [{ project: "b", total: 20, provider: "codex" }]),
    ],
    now,
  );

  it("draws the whole day, adding up to its total", () => {
    expect(buckets).toHaveLength(24);
    expect(buckets.reduce((sum, bucket) => sum + bucket.totalTokens, 0)).toBe(65);
    expect(buckets[11].claudeTokens).toBe(40);
    expect(buckets[15].codexTokens).toBe(20);
  });

  it("stripes only the running hour and leaves the ones to come empty", () => {
    expect(buckets.flatMap((bucket, hour) => (bucket.partial ? [hour] : []))).toEqual([15]);
    expect(buckets.filter((bucket) => bucket.ahead)).toHaveLength(8);
    expect(buckets[14].ahead).toBe(false);
  });

  it("labels every sixth hour and names the busiest one", () => {
    expect(axisLabels(buckets, "hour").map((label) => label.index)).toEqual([0, 6, 12, 18]);
    const peak = peakIndex(buckets.map((bucket) => bucket.totalTokens))!;
    expect(peak).toBe(11);
    expect(peakLabel(buckets[peak], "hour")).toMatch(/^11(:00|\sAM)$/);
  });

  it("counts another time zone's hour that hasn't come here yet", () => {
    const later = bucketHours([day("2026-10-25T18", [{ project: "a", total: 7 }])], now);
    expect(later[18]).toMatchObject({ totalTokens: 7, ahead: false });
  });
});

describe("chart axis", () => {
  it("labels Mondays on a month of days and finds the peak", () => {
    const days = calendarDays(
      [
        day("2026-10-14", [{ project: "a", total: 50 }]),
        day("2026-10-15", [{ project: "a", total: 9 }]),
      ],
      30,
      TODAY,
    );
    const buckets = bucketDays(days, "day", TODAY);
    const labelled = axisLabels(buckets, "day").map((label) => buckets[label.index].date);
    expect(labelled).toEqual(["2026-09-28", "2026-10-05", "2026-10-12", "2026-10-19"]);
    expect(buckets[peakIndex(buckets.map((b) => b.totalTokens)) ?? -1].date).toBe("2026-10-14");
  });
});
