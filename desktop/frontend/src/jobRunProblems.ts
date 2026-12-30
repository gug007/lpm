import { findActionByPath } from "./actionTree";
import { agentName } from "./agentHandoff";
import { isIssueEvent } from "./jobsEvents";
import type { JobDraft } from "./jobsFormat";
import type { ActionInfo, ProjectInfo } from "./types";

// What the editor knows about where an automation runs. Null is "not known",
// which never counts against the draft.
export interface JobRunFacts {
  // The agent a run with none picked uses.
  defaultAgent: string | null;
  // The actions of the one project it runs in.
  actions: ActionInfo[] | null;
  // An action it already ran in more than one project, which only its config
  // can say.
  keepsSharedAction: boolean;
}

/** The agent a read-only draft would run with full access anyway, by name. The
 *  backend refuses the pair (jobs.rs, jobs/access.rs). */
export function agentIgnoringReadOnly(draft: JobDraft, defaultAgent: string | null): string | null {
  if (draft.runMode !== "prompt" || draft.access !== "read") return null;
  const agent = draft.agent || defaultAgent;
  return agent === "opencode" ? agentName(agent) : null;
}

/** Whether a project's actions are all there: a config that doesn't load, its own
 *  or the repo's, leaves some of them out. */
export function actionsReadable(project: Pick<ProjectInfo, "configError" | "repoConfigError">): boolean {
  return !project.configError && project.repoConfigError?.actions !== false;
}

/** The action a draft names that its project doesn't have. */
export function missingAction(draft: JobDraft, actions: ActionInfo[] | null): string | null {
  const action = draft.action.trim();
  if (draft.runMode !== "action" || !action || !actions) return null;
  return findActionByPath(actions, action) ? null : action;
}

/** An action belongs to one project, so a draft for none or for several still
 *  has to name it. */
export function needsActionProject(draft: JobDraft, keepsSharedAction: boolean): boolean {
  return draft.runMode === "action" && (draft.everyProject || draft.targets.length !== 1) && !keepsSharedAction;
}

/** Why a draft can't run in every project, for one that doesn't already. */
export function everyProjectProblem(draft: JobDraft): string | null {
  if (draft.everyProject) return null;
  if (draft.runMode === "action") return "An action belongs to one project";
  if (draft.scheduleKind !== "event") return null;
  if (draft.eventOn === "mailReceived") return "An email starts one run, not one in each project";
  if (isIssueEvent(draft.eventOn) && draft.eventTracker === "linear") {
    return "A Linear issue starts one run, not one in each project";
  }
  return null;
}
