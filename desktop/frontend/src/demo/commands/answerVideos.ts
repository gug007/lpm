import sampleStill from "../../../../../mobile/shared/demo/answer-video.jpg";
import sampleVideo from "../../../../../mobile/shared/demo/answer-video.mp4";
import { serveMedia } from "../../components/fileMedia";
import type { CommandMap } from "../backend";
import type { AnswerVideo, AnswerVideoDepth } from "../../conversation/answerVideo";
import { isVideoQuality, type VideoQuality } from "../../videoQuality";
import { terminalOfSession } from "../agents/turnFiles";
import { demoNow, listDemoVideo, unlistDemoVideo } from "./makingVideos";

// The demo makes no videos: one goes through its steps in seconds and ends as
// the sample the phones' Demo Mode plays too.
export const STEP_MS = 3000;
export const STEPS = 4;
// How often a step moves on within itself.
export const PARTS = 3;
// The first step with something to see.
export const SCENES = 2;
const kept = new Map<string, AnswerVideo[]>();
// The finished video each new one took the place of, back if that one is stopped.
const before = new Map<string, AnswerVideo>();
const NONE: AnswerVideo[] = [];
let next = 0;

/** A sample session's videos: another list each time they change. */
export const demoVideos = (sessionId: string) => kept.get(sessionId) ?? NONE;

const str = (value: unknown) => (typeof value === "string" ? value : "");
const qualityOf = (value: unknown): VideoQuality => (isVideoQuality(value) ? value : "normal");

const FOLDER = "/Users/demo/Movies/explaincast/why-checkout-checks-your-coupon-twice";
const FILE = `${FOLDER}/why-checkout-checks-your-coupon-twice.mp4`;
const STILL = `${FOLDER}/frames/04-again.jpg`;
serveMedia(FILE, sampleVideo);
serveMedia(STILL, sampleStill);

export const SAMPLE: Pick<AnswerVideo, "title" | "media" | "lines"> = {
  title: "Sample: Why checkout checks your coupon twice",
  media: {
    path: FILE,
    kind: "video",
    made: true,
    duration: 48.2,
    poster: STILL,
    chapters: [
      { at: 0, title: "When it's typed" },
      { at: 9, title: "Taken off" },
      { at: 22, title: "Checked again" },
      { at: 40, title: "Why twice" },
    ],
  },
  lines: [
    {
      at: 0.3,
      text: "You type a coupon code at checkout, and the shop checks it right away. It knows the code, today is inside its dates, and you've spent enough.",
    },
    {
      at: 8.8,
      text: "So twenty percent comes off your subtotal, before tax and shipping go on. Now your total is $56.84.",
    },
    {
      at: 16.6,
      text: "But you haven't ordered yet. Leave that page open for two days, and the code runs out while you're away.",
    },
    {
      at: 22.3,
      text: "So when you place the order, the shop doesn't trust its first answer. It runs the same checks again. The code is still real, but this time its dates have passed.",
    },
    {
      at: 33,
      text: "The coupon comes off the order, the total goes back up, and checkout tells you why. This code has run out.",
    },
    {
      at: 40.3,
      text: "That's why there are two checks. The first one shows you a price. The second makes sure it's still right when you order.",
    },
  ],
};

function advance(project: string, sessionId: string, id: string, part = 1): void {
  setTimeout(() => {
    const videos = demoVideos(sessionId);
    const video = videos.find((v) => v.id === id);
    if (!video) return;
    const step = video.step + Math.floor(part / PARTS);
    const share = (part % PARTS) / PARTS;
    const left = (STEPS - step - share) * STEP_MS;
    const next: AnswerVideo =
      step < STEPS
        ? {
            ...video,
            step,
            now: demoNow(step, share, Date.now() + left),
            still: step < SCENES ? undefined : SAMPLE.media?.poster,
          }
        : { ...video, ...SAMPLE, stage: "ready", now: undefined, still: undefined };
    kept.set(sessionId, videos.map((v) => (v.id === id ? next : v)));
    listDemoVideo(next, project, terminalOfSession(sessionId));
    if (step < STEPS) advance(project, sessionId, id, (part % PARTS) + 1);
  }, STEP_MS / PARTS);
}

export const answerVideoCommands: CommandMap = {
  answer_video_start: (args) => {
    const sessionId = str(args.sessionId);
    const item = str(args.item);
    const video: AnswerVideo = {
      id: `demo-video-${++next}`,
      item,
      depth: str(args.depth) as AnswerVideoDepth,
      quality: qualityOf(args.quality),
      stage: "making",
      step: 0,
      startedAt: Date.now(),
    };
    const was = demoVideos(sessionId).find((v) => v.item === item && v.stage === "ready");
    if (was) before.set(video.id, was);
    kept.set(sessionId, [...demoVideos(sessionId).filter((v) => v.item !== item), video]);
    listDemoVideo(video, str(args.projectName), terminalOfSession(sessionId));
    advance(str(args.projectName), sessionId, video.id);
    return structuredClone(demoVideos(sessionId));
  },
  answer_video_remake: (args) => {
    const sessionId = str(args.sessionId);
    const id = `demo-video-${++next}`;
    const videos = demoVideos(sessionId).map((video): AnswerVideo => {
      if (video.id !== str(args.id)) return video;
      before.set(id, video);
      return { ...video, id, quality: qualityOf(args.quality), stage: "making", step: STEPS - 1, startedAt: Date.now(), still: STILL };
    });
    kept.set(sessionId, videos);
    advance(str(args.projectName), sessionId, id);
    return structuredClone(videos);
  },
  answer_video_remove: (args) => {
    unlistDemoVideo(str(args.id));
    const videos = demoVideos(str(args.sessionId)).flatMap((v) => {
      if (v.id !== str(args.id)) return [v];
      const was = v.stage === "making" && before.get(v.id);
      return was ? [was] : [];
    });
    kept.set(str(args.sessionId), videos);
    return structuredClone(videos);
  },
};
