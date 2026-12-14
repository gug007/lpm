// The Usage popup's Back, week 2 tab and the table under its chart: of the
// computers installed 7–13 days before a day, how many opened lpm that day,
// and how long each day's computers have had lpm. An lpm that sends its
// install age places a computer in its age group (ping/README.md); an older
// one sends only the month it was installed, so it may fall either side of a
// line.
import { add, apart, dayName, nextMonth, when } from "./dates.mjs";

const SHOWN = 30;
const GROUPS = { 0: [0, 0], 1: [1, 1], 2: [2, 6], 7: [7, 13], 14: [14, 29], 30: [30, Infinity] };
const LONGER = [[7, "More than a week"], [14, "More than 2 weeks"], [30, "More than a month"], [90, "More than 3 months"]];

export function backQueries(today) {
  return {
    ages: `SELECT day, age, cohort, SUM(daily) AS n FROM counts
      WHERE kind = 'desktop' AND day > date('${today}', '-${SHOWN} days') GROUP BY day, age, cohort`,
    aged: "SELECT MIN(day) AS day FROM counts WHERE age != ''",
  };
}

const span = (from, to) => (from.slice(0, 7) === to.slice(0, 7) ? `${dayName(from)}–${Number(to.slice(8))}` : `${dayName(from)}–${dayName(to)}`);

// The fewest and most days a row's computers can have had lpm on `day`.
function held({ age, cohort }, day) {
  const [low, high] = GROUPS[age] ?? [0, Infinity];
  if (!/^\d{4}-\d{2}$/.test(cohort ?? "")) return [low, high];
  const last = add(`${nextMonth(cohort)}-01`, -1);
  return [Math.max(low, apart(last, day)), Math.min(high, apart(`${cohort}-01`, day))];
}

// Per line, the computers sure to be past it and the most that could be.
function longer(rows, day) {
  return {
    name: when(day, { weekday: "short", month: "short", day: "numeric" }),
    total: rows.reduce((n, row) => n + row.n, 0),
    rows: LONGER.map(([days]) => rows.reduce(([sure, most], row) => {
      const [low, high] = held(row, day);
      return [sure + (low >= days ? row.n : 0), most + (high >= days ? row.n : 0)];
    }, [0, 0])),
  };
}

// From the first day whose week-old installs include some that sent their
// age. A day is partly counted while most of those installs came before
// that: the ones still on an older lpm can't say they're back.
export function back(rows, { today, days }) {
  if (!rows || !days?.length) return null;
  const aged = rows.aged[0]?.day;
  const byDay = new Map();
  for (const row of rows.ages) byDay.set(row.day, [...(byDay.get(row.day) ?? []), row]);
  const installs = new Map(days.map((p) => [p.key, p.installs]));
  const sum = (from, to) => {
    let n = 0;
    for (let day = from; day <= to; day = add(day, 1)) n += installs.get(day) ?? 0;
    return n;
  };
  const list = !aged ? [] : days.filter((p) => p.key >= add(aged, 7) && add(p.key, -13) >= days[0].key && apart(p.key, today) < SHOWN).map((p) => {
    const from = add(p.key, -13), to = add(p.key, -7), of = sum(from, to);
    const before = aged > from ? sum(from, add(aged, -1)) : 0;
    const n = (byDay.get(p.key) ?? []).reduce((all, row) => all + (row.age === "7" ? row.n : 0), 0);
    return { key: p.key, title: p.title, tick: p.tick, day: p.day, current: p.current, n, of, installed: span(from, to), faded: before * 2 > of };
  });
  return {
    since: aged ? dayName(aged) : "",
    days: list,
    names: LONGER.map(([, name]) => name),
    longer: Object.fromEntries([...byDay].map(([day, list]) => [day, longer(list, day)])),
  };
}
