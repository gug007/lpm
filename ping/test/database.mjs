import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { STEPS } from "../src/ping.ts";

const dir = new URL("../migrations/", import.meta.url);
export const MIGRATIONS = readdirSync(dir).sort().map((file) => readFileSync(new URL(file, dir), "utf8"));

export function database(migrations = MIGRATIONS) {
  const db = new DatabaseSync(":memory:");
  db.exec(migrations.join("\n"));
  return db;
}

// One ping into its row, with the fields index.ts binds, in its order.
export function count(insert, { day, version = "0.7.64", os = "macos", kind = "desktop", cohort, age = "", weeks = "", weekly = 0, monthly = 0, installs = 0, steps }) {
  const flags = STEPS.map((s) => (steps?.includes(s) ? 1 : 0));
  insert.run(day, version, os, "aarch64", kind, cohort, age, weeks, weekly, monthly, installs, steps ? 1 : 0, ...flags);
}

export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const monday = (day) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
