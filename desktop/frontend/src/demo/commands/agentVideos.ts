import type { AgentVideo } from "../../conversation/agentVideos";
import { readVideoRequest } from "../../videoRequest";
import { terminalOfSession } from "../agents/turnFiles";
import { PARTS, SAMPLE, STEP_MS, STEPS } from "./answerVideos";
import { demoNow, listDemoVideo } from "./makingVideos";

const kept = new Map<string, AgentVideo[]>();
const NONE: AgentVideo[] = [];
// The first step with something to see.
const SCENES = 2;
let next = 0;

/** The videos a sample session's agent makes: another list each time they change. */
export const demoAgentVideos = (sessionId: string) => kept.get(sessionId) ?? NONE;

function keep(project: string, sessionId: string, video: AgentVideo): void {
  kept.set(sessionId, [...demoAgentVideos(sessionId).filter((v) => v.id !== video.id), video]);
  listDemoVideo({ ...video, answer: false }, project, terminalOfSession(sessionId));
}

function advance(project: string, sessionId: string, video: AgentVideo, part: number): void {
  setTimeout(() => {
    const step = Math.floor(part / PARTS);
    if (step === STEPS) {
      const { title = video.title, media } = SAMPLE;
      return keep(project, sessionId, { ...video, title, media, stage: "ready", now: undefined });
    }
    const share = (part % PARTS) / PARTS;
    const now = demoNow(step, share, Date.now() + (STEPS - step - share) * STEP_MS);
    const further = { ...video, step, now, still: step < SCENES ? undefined : SAMPLE.media?.poster };
    keep(project, sessionId, further);
    advance(project, sessionId, further, part + 1);
  }, STEP_MS / PARTS);
}

/** Has a prompt that asks for a video start one, as explaincast does. */
export function filmDemoRequest(project: string, sessionId: string, prompt: string): void {
  const request = readVideoRequest(prompt);
  if (!request?.about) return;
  const at = Date.now();
  const video: AgentVideo = {
    id: `demo-agent-video-${++next}`,
    title: request.about.split("\n", 1)[0],
    stage: "making",
    step: 0,
    startedAt: at,
    runAt: at,
  };
  keep(project, sessionId, video);
  advance(project, sessionId, video, 1);
}
