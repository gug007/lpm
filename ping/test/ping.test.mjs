import { test } from "node:test";
import assert from "node:assert/strict";
import { NOTE_MAX, parseGoodbye, parsePing, parseStep, utcDay } from "../src/ping.ts";

const TODAY = "2026-11-20";
// The query dailyping.rs sends (dailyping_tests.rs, the_url_carries_flags_and_no_id).
const SENT = "v=0.7.64&os=macos&arch=aarch64&kind=desktop&w=1&m=0&new=0&cohort=2026-09";

const parse = (query) => parsePing(new URLSearchParams(query), TODAY);
const swap = (key, value) => {
  const params = new URLSearchParams(SENT);
  params.set(key, value);
  return params.toString();
};

test("a ping from lpm is read field by field", () => {
  assert.deepEqual(parse(SENT), {
    version: "0.7.64",
    os: "macos",
    arch: "aarch64",
    kind: "desktop",
    cohort: "2026-09",
    weekly: 1,
    monthly: 0,
    installs: 0,
    age: "",
    weeks: "",
    tracked: 0,
    steps: { adding: 0, project: 0, service: 0, terminal: 0, agent: 0, phone: 0 },
  });
  assert.equal(parse(swap("v", "0.7.65-beta.2")).version, "0.7.65-beta.2");
  assert.equal(parse(swap("kind", "host")).kind, "host");
});

test("anything lpm wouldn't send is refused", () => {
  for (const [key, value] of [
    ["v", "dev"],
    ["v", "0.7"],
    ["os", "freebsd"],
    ["arch", "x86 64"],
    ["kind", "phone"],
    ["w", "2"],
    ["m", ""],
    ["new", "yes"],
    ["cohort", "2026-13"],
    ["cohort", "26-09"],
    ["age", "3"],
    ["age", "30+"],
    ["wk", "5"],
    ["wk", "-1"],
    ["s", "project,project"],
    ["s", "projects"],
    ["s", "project,"],
  ]) {
    assert.equal(parse(swap(key, value)), null, `${key}=${value}`);
  }
  const missing = new URLSearchParams(SENT);
  missing.delete("new");
  assert.equal(parse(missing.toString()), null);
});

test("a day is the UTC date", () => {
  assert.equal(utcDay(new Date("2026-11-20T23:59:59-05:00")), "2026-11-21");
});

// lpm treats a refused ping as done for the day, so a refusal loses that
// computer's count for good: an odd install month is kept in range instead.
test("an install month outside lpm's lifetime is kept in range, not refused", () => {
  assert.equal(parse(swap("cohort", "2023-06"))?.cohort, "2026-03");
  assert.equal(parse(swap("cohort", "2026-12"))?.cohort, "2026-11");
  assert.equal(parse(swap("cohort", "2026-09"))?.cohort, "2026-09");
});

// lpm before these fields sends neither, and a ping from it still counts.
test("a ping says its install age and first steps when lpm tracks them", () => {
  const withSteps = parse(`${SENT}&age=2&wk=1&s=adding,project,agent`);
  assert.equal(withSteps.age, "2");
  assert.equal(withSteps.weeks, "1");
  assert.equal(withSteps.tracked, 1);
  assert.deepEqual(withSteps.steps, { adding: 1, project: 1, service: 0, terminal: 0, agent: 1, phone: 0 });
  const noneYet = parse(`${SENT}&age=0&s=`);
  assert.equal(noneYet.tracked, 1);
  assert.deepEqual(Object.values(noneYet.steps), [0, 0, 0, 0, 0, 0]);
  assert.equal(parse(`${SENT}&age=30`).tracked, 0);
});

test("a first step is read, and anything else refused", () => {
  const STEP = "v=0.7.71&os=windows&step=service&age=0";
  assert.deepEqual(parseStep(new URLSearchParams(STEP)), {
    version: "0.7.71",
    os: "windows",
    step: "service",
    age: "0",
  });
  for (const [key, value] of [
    ["step", "deploy"],
    ["age", ""],
    ["age", "5"],
    ["os", "ios"],
    ["v", "latest"],
  ]) {
    const params = new URLSearchParams(STEP);
    params.set(key, value);
    assert.equal(parseStep(params), null, `${key}=${value}`);
  }
});

test("an answer to why someone left keeps only what lpm offers", () => {
  const form = (fields) => parseGoodbye(new URLSearchParams(fields));
  assert.deepEqual(form({ reason: "missing", note: "  no WSL  ", v: "0.7.71", os: "windows" }), {
    version: "0.7.71",
    os: "windows",
    reason: "missing",
    note: "no WSL",
  });
  assert.equal(form({ reason: "spam" }), null);
  assert.equal(form({ note: "hi" }), null);
  const opened = form({ reason: "other", v: "<script>", os: "beos", note: "a\u0000b\nc" });
  assert.deepEqual([opened.version, opened.os, opened.note], ["", "", "ab\nc"]);
  assert.equal(form({ reason: "other", note: "x".repeat(NOTE_MAX + 50) }).note.length, NOTE_MAX);
});
