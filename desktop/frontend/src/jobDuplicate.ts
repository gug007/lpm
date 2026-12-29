// Reading a saved automation into the editor, to change it or to start another
// one from it.
import { readJobPayloadFrom } from "./jobsConfig";
import { defaultJobDraft, payloadToDraft, type JobDraft, type JobInfo } from "./jobsFormat";
import { disambiguateLabelAgainst } from "./terminalLabels";

export async function readJobDraft(project: string, job: JobInfo): Promise<JobDraft> {
  const payload = await readJobPayloadFrom(project, job.source ?? "project", job.id);
  const draft = payload ? payloadToDraft(payload) : defaultJobDraft();
  // Only the shared layer carries a `projects` field: its absence there means
  // every project, while a project- or repo-layer job runs in the one project
  // whose config declares it.
  if (job.source === "global") draft.everyProject = !Array.isArray(payload?.projects);
  else draft.targets = [project];
  return draft;
}

// A new automation with every setting of `job`, named apart from the ones there
// are: "Fix CI copy".
export async function duplicateDraft(project: string, job: JobInfo, names: string[]): Promise<JobDraft> {
  const draft = await readJobDraft(project, job);
  const name = `${draft.label.trim() || job.label || job.id} copy`;
  return { ...draft, label: disambiguateLabelAgainst(name, names), enabled: true };
}
