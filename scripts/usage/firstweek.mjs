// The Usage page's First week board: how far new installs get, how many come
// back the next day, and why people who uninstalled left (ping/README.md).
// Only installs whose lpm says its install age count here, so the numbers
// begin with the first release that sends it.
import { add, dayName, when } from "./dates.mjs";
import { OS } from "./model.mjs";

const WINDOW = 14;
const OSES = Object.keys(OS);
const STEPS = [
  ["project", "Added a project"],
  ["service", "Started a service"],
  ["terminal", "Typed in a terminal"],
  ["agent", "Ran an AI agent"],
  ["phone", "Paired a phone"],
];
const REASONS = {
  broken: "It didn't work",
  confusing: "Couldn't work out how to use it",
  missing: "Missing something they need",
  elsewhere: "Using another tool",
  trying: "Was only trying it out",
  other: "Something else",
};
// The first week of an install: ping/ groups ages 2–6 under "2".
const FIRST_WEEK = new Set(["0", "1", "2"]);

export function firstWeekQueries(today) {
  const t = `'${today}'`;
  return {
    installs: `SELECT day, os, SUM(installs) AS n FROM counts
      WHERE kind = 'desktop' AND age != '' AND day > date(${t}, '-30 days') GROUP BY day, os`,
    back: `SELECT date(day, '-1 day') AS day, os, SUM(daily) AS n, SUM(tracked) AS tracked,
        ${STEPS.map(([id]) => `SUM(${id}) AS ${id}`).join(", ")}
      FROM counts WHERE kind = 'desktop' AND age = '1' AND day > date(${t}, '-30 days') GROUP BY 1, os`,
    steps: `SELECT day, os, step, age, SUM(n) AS n FROM steps
      WHERE day > date(${t}, '-30 days') GROUP BY day, os, step, age`,
    goodbyes: `SELECT reason, os, SUM(n) AS n FROM goodbyes
      WHERE day > date(${t}, '-30 days') GROUP BY reason, os`,
    notes: `SELECT day, version, os, reason, note FROM goodbye_notes
      WHERE day > date(${t}, '-30 days') AND note != '' ORDER BY rowid DESC LIMIT 30`,
  };
}

const total = (rows, field = "n") => rows.reduce((sum, row) => sum + (row[field] ?? 0), 0);

function board(rows, today, os) {
  const pick = (list) => (os === "all" ? list : list.filter((row) => row.os === os));
  const from = add(today, -(WINDOW - 1));
  const [allInstalls, allBack] = [pick(rows.installs), pick(rows.back)];
  const installs = allInstalls.filter((row) => row.day >= from);
  const back = allBack.filter((row) => row.day >= from);
  const steps = pick(rows.steps).filter((row) => row.day >= from && FIRST_WEEK.has(row.age));
  const installed = total(installs);
  const tracked = total(back, "tracked");

  // Days whose next day is over, newest first.
  const days = [];
  for (let day = add(today, -2); days.length < WINDOW; day = add(day, -1)) {
    days.push({
      day,
      name: `${when(day, { weekday: "short" })} ${Number(day.slice(8))}`,
      installs: total(allInstalls.filter((row) => row.day === day)),
      back: total(allBack.filter((row) => row.day === day)),
    });
  }
  const counted = days.filter((d) => d.installs > 0);
  return {
    installs: installed,
    steps: STEPS.map(([id, name]) => ({
      id,
      name,
      n: total(steps.filter((row) => row.step === id)),
      back: tracked ? total(back, id) / tracked : null,
    })),
    returned: { n: total(counted, "back"), of: total(counted, "installs") },
    days,
  };
}

export function firstWeek(rows, today) {
  if (!rows) return { ready: false };
  const first = rows.installs.map((row) => row.day).sort()[0];
  const byOs = Object.fromEntries(["all", ...OSES].map((os) => [os, board(rows, today, os)]));
  const reasons = Object.entries(REASONS)
    .map(([id, name]) => ({ id, name, n: total(rows.goodbyes.filter((row) => row.reason === id)) }))
    .filter((row) => row.n)
    .sort((a, b) => b.n - a.n);
  const notes = rows.notes.map((row) => ({
    day: dayName(row.day),
    reason: REASONS[row.reason] ?? row.reason,
    note: row.note,
    from: [OS[row.os], row.version && `v${row.version}`].filter(Boolean).join(", "),
  }));
  return { ready: true, since: first ? dayName(first) : "", os: byOs, reasons, notes };
}
