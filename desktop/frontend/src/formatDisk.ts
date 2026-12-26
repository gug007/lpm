import { isWindows } from "./platform";

// macOS and Linux count a disk in thousands, as its maker does; Windows in 1024s.
const UNIT = isWindows ? 1024 : 1000;
export const GB = UNIT ** 3;

/** "14.1 GB", as the system's own storage settings would say it. */
export function formatDisk(bytes: number): string {
  let value = Math.max(0, bytes) / UNIT ** 2;
  if (value > 0 && value < 0.9995) return `${Math.max(1, Math.round(value * UNIT))} KB`;
  let unit = "MB";
  for (const bigger of ["GB", "TB"]) {
    if (value < UNIT * 0.9995) break;
    value /= UNIT;
    unit = bigger;
  }
  const digits = unit === "MB" || value >= 99.95 ? 0 : 1;
  return `${value.toFixed(digits).replace(/\.0$/, "")} ${unit}`;
}
