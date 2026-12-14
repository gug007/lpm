import { describe, expect, it } from "vitest";
import {
  TALK_PLACES,
  fullTalkPlan,
  readTalkReply,
  talkAgentLabel,
  talkPlaceLabel,
  talkPlanParts,
  talkPlanReady,
  talkProjectChoices,
  talkProjectLabel,
  talkTabLabel,
  talkVerbLabel,
  type TalkPlan,
} from "./plan";
import { talkChangeSummary } from "./change";

const project = (name: string, label = name) => ({ name, label, parent: "", services: [], actions: [] });
const projects = [project("glimpse"), project("glimpse-api", "Glimpse API"), project("saas-app")];
const plan: TalkPlan = fullTalkPlan({
  project: "glimpse",
  where: "copy",
  agent: "claude",
  prompt: "fix the latest issue",
  label: "latest issue",
});
const tabs = [{ key: "k1", project: "glimpse-api", label: "Fix checkout bug", agent: "claude" }];

describe("the plan's rows", () => {
  it("names where the agent starts, and offers every place", () => {
    expect(talkPlaceLabel("copy")).toBe("Duplicate");
    expect(talkPlaceLabel("worktree")).toBe("Worktree");
    expect(talkPlaceLabel("here")).toBe("In");
    expect(TALK_PLACES.map((p) => p.choice)).toEqual(["In the project", "In a duplicate", "In a worktree"]);
  });

  it("shows projects and agents as the sidebar names them", () => {
    expect(talkProjectLabel("glimpse-api", projects)).toBe("Glimpse API");
    expect(talkProjectLabel("gone", projects)).toBe("gone");
    expect(talkAgentLabel("codex")).toBe("Codex");
  });

  it("holds the plan until it has a project and a prompt", () => {
    const open = { ...plan, project: "" };
    expect(talkPlanReady(open)).toBe(false);
    expect(talkPlanReady({ ...plan, prompt: "  " })).toBe(false);
    expect(talkPlanReady(plan)).toBe(true);
  });

  it("holds a message until it has a tab, and steps until there is one", () => {
    const send = fullTalkPlan({ kind: "send", prompt: "add tests too" });
    expect(talkPlanReady(send)).toBe(false);
    expect(talkPlanReady({ ...send, tab: "k1" })).toBe(true);
    expect(talkPlanReady(fullTalkPlan({ kind: "steps" }))).toBe(false);
    const step = { do: "start" as const, project: "glimpse", services: [], action: "", label: "" };
    expect(talkPlanReady(fullTalkPlan({ kind: "steps", steps: [step] }))).toBe(true);
  });

  it("names a tab by its project and its strip name, and each step's verb", () => {
    expect(talkTabLabel("k1", tabs, projects)).toBe("Glimpse API · Fix checkout bug");
    expect(talkTabLabel("gone", tabs, projects)).toBe("Which agent?");
    expect(talkVerbLabel("action")).toBe("Run");
    expect(talkVerbLabel("restart")).toBe("Restart");
  });
});

describe("talkProjectChoices", () => {
  it("lists what the sentence could have meant first", () => {
    expect(talkProjectChoices(projects, ["saas-app", "gone"]).map((p) => p.name)).toEqual([
      "saas-app",
      "glimpse",
      "glimpse-api",
    ]);
  });
});

describe("readTalkReply", () => {
  it("keeps a plan and says why there is none", () => {
    expect(readTalkReply({ ok: true, plan })).toEqual({ ok: true, plan, candidates: [], tabs: [] });
    const older = { project: "glimpse", where: "here", agent: "claude", prompt: "x", label: "" };
    const filled = readTalkReply({ ok: true, plan: older, tabs });
    expect(filled.ok && "plan" in filled && filled.plan).toEqual({
      ...older,
      kind: "agent",
      tab: "",
      when: "now",
      at: 0,
      repeat: "",
      steps: [],
      todo: "",
      model: "",
      effort: "",
      nextOn: "",
    });
    expect(filled.ok && "tabs" in filled && filled.tabs).toEqual(tabs);
    expect(readTalkReply({ ok: false, error: "A plan can't delete projects.", unsupported: true })).toEqual({
      ok: false,
      error: "A plan can't delete projects.",
      unsupported: true,
    });
    expect(readTalkReply(null)).toEqual({ ok: false, error: "Couldn't make a plan.", unsupported: false });
  });
});

describe("a plan of several, and an answer", () => {
  const steps = fullTalkPlan({ kind: "steps", steps: [{ do: "restart", project: "saas-app", services: [], action: "", label: "" }] });

  it("fills in each part an older plan left out, and is ready only when every part is", () => {
    const parts = fullTalkPlan({ kind: "parts", parts: [steps, { project: "", prompt: "fix the test" } as Partial<TalkPlan> as TalkPlan] });
    expect(parts.parts?.[1].where).toBe("here");
    expect(parts.parts?.[1].model).toBe("");
    expect(talkPlanParts(parts)).toHaveLength(2);
    expect(talkPlanReady(parts)).toBe(false);
    parts.parts![1].project = "saas-app";
    expect(talkPlanReady(parts)).toBe(true);
    expect(talkPlanParts(plan)).toEqual([plan]);
  });

  it("reads an answer with nothing to approve", () => {
    expect(readTalkReply({ ok: true, answer: { title: "Nothing is running.", lines: [] } })).toEqual({
      ok: true,
      answer: { title: "Nothing is running.", lines: [], say: "Nothing is running." },
    });
  });
});

describe("what a change did", () => {
  it("names the parts of the plan it changed", () => {
    const changed = { ...plan, where: "worktree" as const, agent: "codex" };
    expect(talkChangeSummary(plan, changed)).toBe("Changed where it runs and the agent");
    expect(talkChangeSummary(plan, plan)).toBe("Nothing changed");
    expect(talkChangeSummary(plan, fullTalkPlan({ kind: "parts", parts: [plan, plan] }))).toBe("Added to the plan");
  });
});

describe("what a change to a plan of several did", () => {
  it("names what changed inside its parts", () => {
    const steps = fullTalkPlan({ kind: "steps", steps: [{ do: "restart", project: "saas-app", services: [], action: "", label: "" }] });
    const before = fullTalkPlan({ kind: "parts", parts: [steps, plan] });
    const after = fullTalkPlan({ kind: "parts", parts: [steps, { ...plan, where: "worktree", agent: "codex", label: "talk" }] });
    expect(talkChangeSummary(before, after)).toBe("Changed where it runs, the name and the agent");
    expect(talkChangeSummary(before, fullTalkPlan({ kind: "parts", parts: [steps, plan, plan] }))).toBe("Added to the plan");
  });
});
