import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../bridge/commands", () => ({}));
vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { poolQuestions, poolQuestionText, questionsOutdated } from "./claudePoolQuestion";
import { useAccountsStore } from "./store/accounts";
import type { ClaudePool, PoolPick, PoolSkip, PoolView } from "./store/claudePool";

const NOW = 1_800_000_000_000;
const inMins = (mins: number) => NOW / 1000 + mins * 60;
const hit = (window: "fiveHour" | "weekly", mins: number): PoolSkip => ({
  kind: "hit",
  window,
  resetsAt: mins ? inMins(mins) : 0,
});
const near = (percent: number, mins: number): PoolSkip => ({
  kind: "near",
  window: "fiveHour",
  percent,
  resetsAt: inMins(mins),
});

const LABELS: Record<string, string> = { "saas-app": "SaaS app" };
const nameOf = (project: string) => LABELS[project] ?? project;

function view(project: string | null, pick: PoolPick, current = "default"): PoolView {
  return { key: project ? `project:${project}` : "__main__", project, members: ["default", "personal"], current, pick };
}

function pool(pools: PoolView[], ids = ["default", "personal"]): ClaudePool {
  return {
    enabled: true,
    active: true,
    mode: "ask",
    consented: true,
    unavailable: null,
    paused: null,
    held: null,
    switchAt: 90,
    maxMembers: 3,
    main: ["default", "personal"],
    allowed: [],
    accounts: ids.map((id) => ({ id, confirmed: true, signedIn: true, email: "", plan: "max", planLabel: "Max" })),
    pools,
  };
}

const toPersonal: PoolPick = { id: "personal", kind: "first", skipped: [{ id: "default", skip: near(93, 85) }] };
const allOut: PoolPick = {
  id: "personal",
  kind: "soonestReset",
  skipped: [
    { id: "default", skip: hit("weekly", 3000) },
    { id: "personal", skip: hit("fiveHour", 105) },
  ],
};

function texts(state: ClaudePool, now = NOW) {
  return poolQuestions(state, {}, now).map((q) => poolQuestionText(q, state, nameOf, now));
}

beforeEach(() => {
  useAccountsStore.setState({
    accounts: [
      { id: "personal", label: "Personal" },
      { id: "work", label: "Work" },
    ],
  });
});

describe("one question per move", () => {
  it("covers every pool making the same move, named as the sidebar names them", () => {
    const state = pool([view(null, toPersonal), view("saas-app", toPersonal), view("docs-site", toPersonal)]);
    expect(texts(state)).toEqual([
      {
        title: "Main login is at 93% of its 5-hour limit, resets in 1h 25m",
        body:
          "Start new Claude sessions on Personal? This covers SaaS app, docs-site and every project without its own accounts. " +
          "Sessions already running stay where they are.",
      },
    ]);
  });

  it("asks apart for another account or another reason", () => {
    const toWork: PoolPick = { ...toPersonal, id: "work" };
    const state = pool([view(null, toPersonal), view("a", toWork), view("b", allOut), view("c", toPersonal, "work")]);
    expect(poolQuestions(state, {}, NOW).map((q) => q.views.map((v) => v.project))).toEqual([[null], ["a"], ["b"], ["c"]]);
  });

  it("leaves out a pool already put off", () => {
    const state = pool([view(null, toPersonal), view("a", toPersonal)]);
    const [question] = poolQuestions(state, { __main__: "default>personal" }, NOW);
    expect(question.views.map((v) => v.key)).toEqual(["project:a"]);
    expect(poolQuestionText(question, state, nameOf, NOW).body).toContain("Start new Claude sessions in a on Personal?");
  });

  it("counts the projects past the first few and keeps the whole list", () => {
    const state = pool(["a", "b", "c", "d", "e", "f", "g"].map((p) => view(p, toPersonal)));
    const [text] = texts(state);
    expect(text.body).toContain("This covers a, b, c and 4 more.");
    expect(text.allCovered).toBe("a, b, c, d, e, f and g");
  });
});

describe("every account at a limit", () => {
  it("says so, and which one resets first", () => {
    expect(texts(pool([view(null, allOut)]))).toEqual([
      {
        title: "Every account is at a limit",
        body:
          "Personal resets first, in 1h 45m. Main login resets in 2d 2h. " +
          "Start new Claude sessions on Personal? Sessions already running stay where they are.",
      },
    ]);
  });

  it("doesn't speak for an account that takes no turns there", () => {
    const ids = ["default", "personal", "work"];
    expect(texts(pool([view(null, allOut)], ids))[0].title).toBe("Every account taking turns is at a limit");
    expect(texts(pool([view("saas-app", allOut)], ids))[0].title).toBe("Every account SaaS app can use is at a limit");
  });

  it("doesn't claim a limit whose end nobody gave", () => {
    const unknown: PoolPick = {
      ...allOut,
      skipped: [allOut.skipped[0], { id: "personal", skip: hit("fiveHour", 0) }],
    };
    const [text] = texts(pool([view(null, unknown)]));
    expect(text.title).toBe("Main login hit its weekly limit, resets in 2d 2h");
    expect(text.body).toContain("Personal was at a limit too when lpm last read it.");
  });

  it("goes once the first of them has reset", () => {
    const state = pool([view(null, allOut)]);
    const after = inMins(105) * 1000;
    expect(questionsOutdated(state, {}, after - 1)).toBe(false);
    expect(questionsOutdated(state, {}, after)).toBe(true);
    expect(texts(state, after)).toEqual([]);
  });
});
