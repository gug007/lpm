// What a video can be about without a typed prompt: Send asks for the first
// with an empty field while video is on, and its menu lists them all. Kept in
// step with lpm Link's `VideoSubject` (iOS and Android), so a phone asks with
// the same words.
export type VideoSubjectId = "recap" | "changes" | "commit" | "project" | "demo";

export interface VideoSubject {
  id: VideoSubjectId;
  label: string;
  description: string;
  prompt: string;
}

// What the project shows right now, which decides the subjects that apply.
export interface VideoSubjectContext {
  gitRepo: boolean;
  // Files with uncommitted changes.
  changed: number;
  // A service of the project is up.
  appRunning: boolean;
}

export const DEFAULT_VIDEO_SUBJECT: VideoSubjectId = "recap";

// Send's face while an empty field asks for the default subject.
export const VIDEO_SUBJECT_SEND_LABEL = "Recap as video";

const filesLabel = (n: number) => `${n} uncommitted ${n === 1 ? "file" : "files"}`;

export function videoSubjects({ gitRepo, changed, appRunning }: VideoSubjectContext): VideoSubject[] {
  const all: (VideoSubject | null)[] = [
    {
      id: "recap",
      label: "What you just did",
      description: "A recap of this session",
      prompt: "Recap what you did in this session: what changed, why, and how to try it --for me",
    },
    gitRepo && changed > 0
      ? {
          id: "changes",
          label: "My changes",
          description: filesLabel(changed),
          prompt: "Walk me through my uncommitted changes --for me",
        }
      : null,
    gitRepo
      ? {
          id: "commit",
          label: "Last commit",
          description: "What it changed and why",
          prompt: "Explain the last commit: what it changed and why --for me",
        }
      : null,
    {
      id: "project",
      label: "This project",
      description: "A tour of what it does and how it's built",
      prompt: "Give a tour of this project: what it does and how it is put together",
    },
    appRunning
      ? {
          id: "demo",
          label: "Demo the app",
          description: "Shows the running app in use",
          prompt: "Demo the running app: open it at its local address and show its main flows",
        }
      : null,
  ];
  return all.filter((s): s is VideoSubject => s !== null);
}
