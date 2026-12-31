import { count } from "../count";

// "Runs out in 9 minutes", rounded up so it never says zero while it still works.
export function runsOutIn(expiresAt: number, now: number): string {
  const minutes = Math.ceil((expiresAt - now) / 60_000);
  if (minutes <= 1) return "Runs out in a minute";
  if (minutes < 60) return `Runs out in ${minutes} minutes`;
  return `Runs out in ${count(Math.floor(minutes / 60), "hour", "hours")}`;
}
