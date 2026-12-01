import { describe, expect, it } from "vitest";
import {
  TALK_PLACES,
  fullTalkPlan,
  readTalkReply,
  talkAgentLabel,
  talkPlaceLabel,
  talkPlanReady,
  talkProjectChoices,
  talkProjectLabel,
  talkTabLabel,
  talkVerbLabel,
  type TalkPlan,
} from "./plan";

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
    expect(filled.ok && filled.plan).toEqual({ ...older, kind: "agent", tab: "", when: "now", at: 0, repeat: "", steps: [], todo: "" });
    expect(filled.ok && filled.tabs).toEqual(tabs);
    expect(readTalkReply({ ok: false, error: "A plan can't delete projects.", unsupported: true })).toEqual({
      ok: false,
      error: "A plan can't delete projects.",
      unsupported: true,
    });
    expect(readTalkReply(null)).toEqual({ ok: false, error: "Couldn't make a plan.", unsupported: false });
  });
});
