import type { JobInfo } from "./jobsFormat";
import { parsePeerMarker, stripMarker } from "./peer/markers";
import { GLOBAL_TERMINALS_KEY } from "./terminals";

export interface JobMemory {
  session: string;
  // When a run in the project last saved it, unix seconds; null before the first.
  savedAt: number | null;
  // Whose Memory tab shows it: null before the first save, and for an automation
  // in no project on a connected computer, whose own Terminals page does.
  holder: string | null;
}

// What an automation's runs in `project` remember; null when they keep nothing.
export function jobMemoryIn(job: Pick<JobInfo, "memory">, project: string): JobMemory | null {
  if (!job.memory) return null;
  const savedAt = job.memory.saved.find((s) => s.project === project)?.at ?? null;
  const elsewhere = !!parsePeerMarker(project) && !stripMarker(project);
  return {
    session: job.memory.session,
    savedAt,
    holder: savedAt === null || elsewhere ? null : project || GLOBAL_TERMINALS_KEY,
  };
}
