import sampleStill from "../../../../../mobile/shared/demo/answer-video.jpg";
import sampleVideo from "../../../../../mobile/shared/demo/answer-video.mp4";
import { serveMedia } from "../../components/fileMedia";
import type { CommandMap } from "../backend";
import type { AnswerVideo, AnswerVideoDepth } from "../../conversation/answerVideo";

// The demo makes no videos: one goes through its steps in seconds and ends as
// the sample the phones' Demo Mode plays too.
const STEP_MS = 3000;
const STEPS = 4;
const kept = new Map<string, AnswerVideo[]>();
const NONE: AnswerVideo[] = [];
let next = 0;

/** A sample session's videos: another list each time they change. */
export const demoVideos = (sessionId: string) => kept.get(sessionId) ?? NONE;

const str = (value: unknown) => (typeof value === "string" ? value : "");

const FOLDER = "/Users/demo/Movies/explaincast/why-checkout-checks-your-coupon-twice";
const FILE = `${FOLDER}/why-checkout-checks-your-coupon-twice.mp4`;
const STILL = `${FOLDER}/frames/04-again.jpg`;
serveMedia(FILE, sampleVideo);
serveMedia(STILL, sampleStill);

const SAMPLE: Pick<AnswerVideo, "title" | "media" | "lines"> = {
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

function advance(sessionId: string, id: string): void {
  setTimeout(() => {
    const videos = demoVideos(sessionId);
    const video = videos.find((v) => v.id === id);
    if (!video) return;
    const step = video.step + 1;
    const now: AnswerVideo = step < STEPS ? { ...video, step } : { ...video, ...SAMPLE, stage: "ready" };
    kept.set(sessionId, videos.map((v) => (v.id === id ? now : v)));
    if (step < STEPS) advance(sessionId, id);
  }, STEP_MS);
}

export const answerVideoCommands: CommandMap = {
  answer_video_start: (args) => {
    const sessionId = str(args.sessionId);
    const item = str(args.item);
    const video: AnswerVideo = {
      id: `demo-video-${++next}`,
      item,
      depth: str(args.depth) as AnswerVideoDepth,
      stage: "making",
      step: 0,
      startedAt: Date.now(),
    };
    kept.set(sessionId, [...demoVideos(sessionId).filter((v) => v.item !== item), video]);
    advance(sessionId, video.id);
    return structuredClone(demoVideos(sessionId));
  },
  answer_video_remove: (args) => {
    const videos = demoVideos(str(args.sessionId)).filter((v) => v.id !== str(args.id));
    kept.set(str(args.sessionId), videos);
    return structuredClone(videos);
  },
};
