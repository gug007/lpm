import { shortUsageDate } from "../../agentUsageFormat";
import { type ChartBucket, type Grain, hourOf } from "./chartBuckets";
import { monthKey, monthName, rangeLabel, weekdayIndex } from "./statsDates";

export interface AxisLabel {
  index: number;
  label: string;
}

function monthYear(date: string): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", year: "2-digit" }).format(
    new Date(`${date}T12:00:00`),
  );
}

const HOUR_LABEL_STEP = 6;

const twelveHour = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12;
const hourFormat = new Intl.DateTimeFormat(
  undefined,
  twelveHour ? { hour: "numeric" } : { hour: "2-digit", minute: "2-digit" },
);

/** "11 AM", or "11:00" on a 24-hour clock. */
function hourLabel(bucket: ChartBucket): string {
  return hourFormat.format(new Date(2026, 0, 1, hourOf(bucket.date)));
}

function startsMonth(bucket: ChartBucket): string | null {
  if (bucket.date.endsWith("-01")) return bucket.date;
  const nextMonth = `${monthKey(bucket.end)}-01`;
  return monthKey(bucket.end) !== monthKey(bucket.date) ? nextMonth : null;
}

function candidates(buckets: ChartBucket[], grain: Grain): AxisLabel[] {
  if (grain === "hour") {
    return buckets.flatMap((bucket, index) =>
      index % HOUR_LABEL_STEP === 0 ? [{ index, label: hourLabel(bucket) }] : [],
    );
  }
  if (buckets.length <= 1 || (grain === "day" && buckets.length <= 8)) {
    return buckets.map((bucket, index) => ({ index, label: shortUsageDate(bucket.date) }));
  }
  if (grain === "month") {
    const years = new Set(buckets.map((bucket) => bucket.date.slice(0, 4))).size;
    return buckets.map((bucket, index) => ({
      index,
      label: years > 1 ? monthYear(bucket.date) : monthName(bucket.date),
    }));
  }
  if (grain === "day" && buckets.length <= 62) {
    return buckets.flatMap((bucket, index) =>
      weekdayIndex(bucket.date) === 0 ? [{ index, label: shortUsageDate(bucket.date) }] : [],
    );
  }
  const labels: AxisLabel[] = [{ index: 0, label: shortUsageDate(buckets[0].date) }];
  buckets.forEach((bucket, index) => {
    const month = startsMonth(bucket);
    if (month && index > 0) labels.push({ index, label: monthName(month) });
  });
  return labels;
}

/** Labels for the x axis, thinned so neighbours never crowd each other. */
export function axisLabels(buckets: ChartBucket[], grain: Grain): AxisLabel[] {
  const gap = Math.max(1, Math.ceil(buckets.length * 0.1));
  const kept: AxisLabel[] = [];
  for (const label of candidates(buckets, grain)) {
    const last = kept[kept.length - 1];
    if (!last || label.index - last.index >= gap) kept.push(label);
  }
  return kept;
}

export function bucketLabel(bucket: ChartBucket, grain: Grain): string {
  if (grain === "hour") return hourLabel(bucket);
  if (grain === "month") return monthName(bucket.date, true);
  if (grain === "week") return rangeLabel(bucket.date, bucket.end);
  return shortUsageDate(bucket.date);
}

export function peakLabel(bucket: ChartBucket, grain: Grain): string {
  if (grain === "hour") return hourLabel(bucket);
  if (grain === "month") return monthName(bucket.date);
  if (grain === "week") return `week of ${shortUsageDate(bucket.date)}`;
  return shortUsageDate(bucket.date);
}

/** The tallest bar, the first of equals. */
export function peakIndex(totals: number[]): number | null {
  const tallest = Math.max(0, ...totals);
  return tallest > 0 ? totals.indexOf(tallest) : null;
}
