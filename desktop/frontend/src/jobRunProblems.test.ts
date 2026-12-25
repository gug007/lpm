import { describe, expect, it } from "vitest";
import { defaultJobDraft, validateJobDraft, type JobDraft } from "./jobsFormat";
import { actionsReadable, agentIgnoringReadOnly, missingAction, type JobRunFacts } from "./jobRunProblems";
import type { ActionInfo } from "./types";

const action = (name: string, children?: ActionInfo[]): ActionInfo => ({
  name,
  label: name,
  cmd: "make",
  confirm: false,
  display: "header",
  type: "",
  children,
});
const ACTIONS = [action("deploy"), action("test", [action("test:unit")])];

const facts = (over: Partial<JobRunFacts> = {}): JobRunFacts => ({
  defaultAgent: "claude",
  actions: ACTIONS,
  keepsSharedAction: false,
  ...over,
});
const prompt = (over: Partial<JobDraft> = {}): JobDraft => ({
  ...defaultJobDraft(),
  label: "Triage",
  prompt: { ...defaultJobDraft().prompt, text: "Look around." },
  access: "read",
  ...over,
});
const runs = (name: string, over: Partial<JobDraft> = {}): JobDraft => ({
  ...defaultJobDraft(),
  label: "Deploy",
  runMode: "action",
  action: name,
  targets: ["web"],
  ...over,
});

describe("a read-only prompt", () => {
  it("is held back from OpenCode, picked or as the default", () => {
    expect(validateJobDraft(prompt({ agent: "opencode" }), facts())).toBe("OpenCode can't run read only.");
    expect(validateJobDraft(prompt(), facts({ defaultAgent: "opencode" }))).toBe("OpenCode can't run read only.");
    expect(validateJobDraft(prompt({ access: "full" }), facts({ defaultAgent: "opencode" }))).toBeNull();
    expect(validateJobDraft(prompt({ agent: "codex" }), facts({ defaultAgent: "opencode" }))).toBeNull();
  });

  it("isn't judged by a default nobody knows", () => {
    expect(agentIgnoringReadOnly(prompt(), null)).toBeNull();
    expect(validateJobDraft(prompt(), facts({ defaultAgent: null }))).toBeNull();
  });

  it("is only a prompt's rule", () => {
    expect(agentIgnoringReadOnly({ ...prompt({ agent: "opencode" }), runMode: "cmd" }, null)).toBeNull();
  });
});

describe("an action", () => {
  it("has to be one its project has", () => {
    expect(validateJobDraft(runs("deploy"), facts())).toBeNull();
    expect(validateJobDraft(runs("test:unit"), facts())).toBeNull();
    expect(validateJobDraft(runs("deploy-preview"), facts())).toBe("Choose an action to run.");
    expect(missingAction(runs("deploy-preview"), ACTIONS)).toBe("deploy-preview");
    expect(missingAction(runs("deploy"), [])).toBe("deploy");
  });

  it("isn't called missing while the project's actions can't be read", () => {
    expect(validateJobDraft(runs("deploy-preview"), facts({ actions: null }))).toBeNull();
    expect(actionsReadable({})).toBe(true);
    expect(actionsReadable({ configError: "line 3" })).toBe(false);
    expect(actionsReadable({ repoConfigError: { error: "line 3", actions: false } })).toBe(false);
    expect(actionsReadable({ repoConfigError: { error: "line 3", actions: true } })).toBe(true);
  });

  it("needs its one project, unless it already runs in several", () => {
    const wanted = "Choose the project the action belongs to.";
    const none = facts({ actions: null });
    expect(validateJobDraft(runs("deploy", { targets: [] }), none)).toBe(wanted);
    expect(validateJobDraft(runs("deploy", { targets: ["web", "api"] }), none)).toBe(wanted);
    expect(
      validateJobDraft(runs("deploy", { targets: ["web", "api"] }), { ...none, keepsSharedAction: true }),
    ).toBeNull();
  });
});
