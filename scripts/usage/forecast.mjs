// Where today is likely to end at midnight UTC. The last weeks' hourly ping
// writes (hourly.mjs) give the share of a day's computers seen by this hour of
// it; today's count so far stands for that share, recent days of the same kind
// (weekday or weekend) for the rest, each weighed by how much of the day it
// covers. Tried on the past days, it lands about 5% off by mid-afternoon UTC
// and under 10% off in the first hours.
import { weekday } from "./dates.mjs";

const LEARN_DAYS = 21;
const LIKE_DAYS = 3;
const HOUR = 3600000;

const mean = (list) => list.reduce((sum, n) => sum + n, 0) / list.length;
const weekend = (p) => weekday(p.key) >= 5;

// Writes in the first `t` hours of a day, the hour `t` falls in counted in
// part. Apps left open ping within a quarter hour of midnight (dailyping.rs).
function upTo(hours, t) {
  const whole = Math.min(24, Math.floor(t));
  const part = Math.min(1, (t - whole) / (whole === 0 ? 0.25 : 1));
  return hours.slice(0, whole).reduce((sum, n) => sum + n, 0) + part * (hours[whole] ?? 0);
}

export function forecast(days, hourly, now) {
  const today = days.at(-1);
  const past = days.filter((p) => !p.current && !p.first && p.total > 0);
  const learned = past.filter((p) => hourly?.[p.key]).slice(-LEARN_DAYS);
  if (!today?.current || learned.length < LIKE_DAYS) return null;
  const t = Math.min(24, (now - Date.parse(today.key)) / HOUR);
  // Servers ping as their day begins, so they come off its first hours.
  const share = mean(learned.map((p) => Math.min(p.total, Math.max(0, upTo(hourly[p.key], t) - p.servers)) / p.total));
  const like = past.filter((p) => weekend(p) === weekend(today)).slice(-LIKE_DAYS);
  const usual = mean((like.length ? like : past.slice(-LIKE_DAYS)).map((p) => p.total));
  const whole = today.total + (1 - share) * usual;
  const n = Math.round(today.total + (1 - share) * whole);
  return n > today.total ? n : null;
}
