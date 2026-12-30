import { test } from "node:test";
import assert from "node:assert/strict";
import { COUNT_PING, reports } from "../src/queries.ts";
import { addDays, count, database, monday } from "./database.mjs";

const lowerEnd = (groups, n) => String(groups.findLast((from) => n >= from));
const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

// A computer pings on each of its days as dailyping.rs does; one on an older
// lpm (`old`) says no weeks.
function run(db, computers) {
  const insert = db.prepare(COUNT_PING);
  for (const { installed, days, os = "macos", old } of computers) {
    let last = null;
    for (const day of days) {
      const weekly = last === null || monday(last) !== monday(day) ? 1 : 0;
      count(insert, {
        day,
        os,
        cohort: installed.slice(0, 7),
        age: lowerEnd([0, 1, 2, 7, 14, 30], daysBetween(installed, day)),
        weeks: weekly && !old ? lowerEnd([0, 1, 2, 3, 4, 8], daysBetween(monday(installed), monday(day)) / 7) : "",
        weekly,
        installs: last === null && daysBetween(installed, day) < 3 ? 1 : 0,
      });
      last = day;
    }
  }
}

// 120 computers over ten weeks, each used on its own scatter of days.
function crowd() {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  return Array.from({ length: 120 }, () => {
    const installed = addDays("2027-01-04", Math.floor(random() * 63));
    const [keen, stays] = [random(), random() * 80];
    const days = [installed];
    for (let n = 1; n < stays; n++) if (random() < keen) days.push(addDays(installed, n));
    return { installed, days: days.filter((d) => d <= "2027-03-17"), os: random() < 0.5 ? "macos" : "windows" };
  });
}

const TODAY = "2027-03-17";
const cell = (n, of) => (of ? `${Math.round((100 * n) / of)}% (${n} of ${of})` : "");
const read = (db, title, today = TODAY) => db.prepare(reports(today)[title]).all();
const STILL = "Still using it, by the week they installed";
const BACK = "Coming back after installing, by week";

test("each install week's later weeks count its computers once", () => {
  const db = database();
  const computers = crowd();
  run(db, computers);
  const rows = read(db, STILL);
  assert.deepEqual(
    [...new Set(rows.map((r) => r.installed))],
    ["2027-03-01", "2027-02-22", "2027-02-15", "2027-02-08", "2027-02-01", "2027-01-25", "2027-01-18"],
  );
  for (const row of rows) {
    const cohort = computers.filter((c) => monday(c.installed) === row.installed && ["all", c.os].includes(row.os));
    assert.equal(row.installs, cohort.length);
    for (const n of [1, 2, 3]) {
      const week = addDays(row.installed, 7 * n);
      const used = cohort.filter((c) => c.days.some((d) => monday(d) === week)).length;
      assert.equal(row[`week_${n}`], week < monday(TODAY) ? cell(used, cohort.length) : "", `${row.installed} ${row.os} ${n}`);
    }
  }
});

test("the next day and month 2 count the computers that came back", () => {
  const db = database();
  const computers = crowd();
  run(db, computers);
  const first = computers.map((c) => c.installed).sort()[0];
  const rows = read(db, BACK);
  assert.ok(rows.some((r) => r.month_2 === "") && rows.some((r) => r.month_2 !== ""));
  assert.deepEqual([...new Set(rows.map((r) => r.week))].slice(0, 2), ["2027-03-08", "2027-03-01"]);
  for (const row of rows) {
    const mine = computers.filter((c) => ["all", c.os].includes(row.os));
    const next = mine.filter((c) => monday(addDays(c.installed, 1)) === row.week);
    assert.equal(row.next_day, cell(next.filter((c) => c.days.includes(addDays(c.installed, 1))).length, next.length));
    const older = mine.filter((c) => {
      const weeks = daysBetween(monday(c.installed), row.week) / 7;
      return weeks >= 4 && weeks <= 7;
    });
    const counted = addDays(row.week, -49) >= first;
    assert.equal(row.month_2, !counted ? "" : cell(older.filter((c) => c.days.some((d) => monday(d) === row.week)).length, older.length));
  }
});

test("weeks 2 to 4 are set against the installs that old on the Monday", () => {
  const db = database();
  const on = (installed, ...days) => ({ installed, days: [installed, ...days] });
  run(db, [
    on("2027-01-20"),
    on("2027-02-01", "2027-02-22"),
    on("2027-02-02"),
    on("2027-02-09", "2027-02-22", "2027-02-23"),
    on("2027-02-10", "2027-02-24"),
    on("2027-02-11", "2027-02-20"),
    on("2027-02-15"),
  ]);
  const row = read(db, BACK).find((r) => r.week === "2027-02-22" && r.os === "all");
  assert.deepEqual([row.week_2, row.weeks_3_4], ["25% (1 of 4)", "100% (2 of 2)"]);
  assert.equal(read(db, BACK).find((r) => r.week === "2027-02-15").weeks_3_4, "");
});

test("weeks when lpm didn't say them yet are left out, not shown as nobody", () => {
  const db = database();
  const install = (installed, old, ...days) => ({ installed, old, days: [installed, ...days] });
  run(db, [
    install("2027-02-15", true, "2027-02-22"),
    install("2027-02-16", false),
    install("2027-02-22", false, "2027-03-02"),
    install("2027-02-23", false),
    install("2027-02-24", false),
    install("2027-02-25", false, "2027-03-09"),
    install("2027-02-26", true, "2027-03-01"),
  ]);
  const all = read(db, STILL).filter((r) => r.os === "all");
  assert.deepEqual(all.map((r) => [r.installed, r.installs, r.week_1, r.week_2, r.week_3]), [
    ["2027-02-22", 5, "20% (1 of 5)", "20% (1 of 5)", ""],
  ]);
});
