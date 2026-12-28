import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AnswerVideo } from "../../conversation/answerVideo";
import { answerVideoCommands, STEP_MS, STEPS } from "./answerVideos";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const chat = { projectName: "web", provider: "claude", sessionId: "stopped" };
const run = (command: string, args: object) => answerVideoCommands[command]({ ...chat, ...args }) as AnswerVideo[];

it("brings the finished video back when another one of its answer is stopped", () => {
  const [{ id: first }] = run("answer_video_start", { item: "a", depth: "idea" });
  vi.advanceTimersByTime(STEP_MS * STEPS);
  const [again] = run("answer_video_start", { item: "a", depth: "steps" });
  expect(again).toMatchObject({ stage: "making", depth: "steps" });
  expect(run("answer_video_remove", { id: again.id })).toMatchObject([{ id: first, stage: "ready", depth: "idea" }]);
  const [sharper] = run("answer_video_remake", { id: first, quality: "high" });
  expect(run("answer_video_remove", { id: sharper.id })).toMatchObject([{ id: first, stage: "ready" }]);
  expect(run("answer_video_remove", { id: first })).toEqual([]);
});
