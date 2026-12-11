import { ListJobs, StartProjectWithServices } from "../../bridge/commands";
import { makeCopyForTask } from "../copyForTask";
import { saveJobDraft } from "../jobsSave";
import { toast } from "../notifications/toast";
import { projectStartProfile } from "../projectStartProfile";
import { startPromptInNewTab } from "../sendToNewTab";
import { addTodo, findTodo } from "../store/todos";
import { runTodoIn } from "../todoRun";
import { todoText } from "../todos";
import { useAppStore } from "../store/app";
import { schedulePrompt, sendPromptNow, type ScheduledPromptKind } from "../store/sendLater";
import { useTerminalTargets } from "../store/terminalTargets";
import type { TalkPlan, TalkStep } from "./plan";
import { talkJobDraft } from "./when";

// Runs an approved plan behind whatever is on screen, the way the buttons it
// stands for would. False when nothing ran, which the step that failed has
// already said in its own toast.
export async function runTalkPlan(plan: TalkPlan): Promise<boolean> {
  if (plan.kind === "todo") return saveTodo(plan);
  if (plan.kind === "steps") return runSteps(plan.steps);
  if (plan.kind === "send") return sendToTab(plan);
  if (plan.when === "at") return saveAutomation(plan);
  return startAgent(plan);
}

async function saveTodo(plan: TalkPlan): Promise<boolean> {
  await addTodo(plan.project, todoText(plan.label, plan.prompt));
  return true;
}

// The copy is made as the Duplicate dialog makes one, then the agent starts in
// it with the prompt the way a phone's New Tab starts one. A saved to-do runs
// as the To-dos page runs it, so it shows Running until its agent is done.
async function startAgent(plan: TalkPlan): Promise<boolean> {
  const todo = plan.todo ? findTodo(plan.todo) : undefined;
  if (todo) return runTodoIn({ ...todo, project: plan.project || todo.project }, plan.agent, plan.where);
  let target = plan.project;
  if (plan.where !== "here") {
    target = await makeCopyForTask(plan.project, plan.where, plan.label);
    if (!target) return false;
  }
  startPromptInNewTab(target, { agent: plan.agent }, plan.prompt, {});
  return true;
}

// A new agent later or on a schedule is an automation of the project, so it
// runs whether or not anything is open then.
async function saveAutomation(plan: TalkPlan): Promise<boolean> {
  const jobs = ((await ListJobs(plan.project).catch(() => [])) ?? []) as { id?: string }[];
  await saveJobDraft(
    talkJobDraft(plan),
    null,
    jobs.map((j) => j.id ?? "").filter(Boolean),
  );
  return true;
}

// A message for an open agent goes through Send later, which waits for the
// agent where it should and never types into a question it is asking.
async function sendToTab(plan: TalkPlan): Promise<boolean> {
  const tab = useTerminalTargets.getState().byProject[plan.project]?.find((t) => t.historyKey === plan.tab);
  const kind: ScheduledPromptKind = plan.when === "done" ? "done" : "time";
  const item = await schedulePrompt({
    projectName: plan.project,
    historyKey: plan.tab,
    terminalLabel: tab?.label ?? "",
    agent: plan.agent,
    text: plan.prompt.trim(),
    images: {},
    dueAt: plan.when === "at" ? plan.at : Date.now(),
    kind,
  });
  if (plan.when === "now") await sendPromptNow(item.id);
  return true;
}

async function runStep(step: TalkStep): Promise<void> {
  const app = useAppStore.getState();
  const { project, services } = step;
  if (step.do === "action") {
    const action = app.projects.find((p) => p.name === project)?.actions.find((a) => a.name === step.action);
    // One that asks for values or a confirmation asks on screen; any other runs out of sight.
    const asks = (action?.inputs?.length ?? 0) > 0 || action?.confirm === true;
    app.triggerRemoteAction(project, step.action, asks ? undefined : {}, !asks);
    return;
  }
  if (services.length === 0) {
    const info = app.projects.find((p) => p.name === project);
    if (step.do === "start") await app.startProject(project, info ? projectStartProfile(info) : "", true);
    else if (step.do === "stop") await app.stopProject(project);
    else await app.restartProject(project, "");
    return;
  }
  if (step.do === "start") {
    try {
      await StartProjectWithServices(project, services);
    } catch (err) {
      toast.error(`Failed to start ${services.join(", ")}: ${String(err)}`);
    }
    await app.refreshProjects();
    return;
  }
  for (const service of services) {
    if (step.do === "stop") await app.stopService(project, service);
    else await app.restartService(project, service);
  }
}

async function runSteps(steps: TalkStep[]): Promise<boolean> {
  for (const step of steps) await runStep(step);
  return true;
}
