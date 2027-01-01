import { beforeEach, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({
  AnswerTabRequest: vi.fn(async (..._args: unknown[]) => {}),
  heard: (_asked: { request: number; terminalId: string; aside?: boolean }) => {},
}));
const screen = vi.hoisted(() => ({ sessions: new Map<string, unknown>(), asks: false, aside: false, question: null as unknown }));
vi.mock("../../bridge/commands", () => ({ AnswerTabRequest: bridge.AnswerTabRequest }));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (_event: string, heard: typeof bridge.heard) => {
    bridge.heard = heard;
    return () => {};
  },
}));
vi.mock("../components/InteractivePane", () => ({ interactiveSessions: screen.sessions }));
vi.mock("./screenAsks", () => ({ screenAsks: () => screen.asks, asksAside: () => screen.aside, screenQuestion: () => screen.question }));

import { startScreenAskRequests, startScreenQuestionRequests } from "./screenAskRequests";

beforeEach(() => {
  bridge.AnswerTabRequest.mockClear();
  screen.sessions.clear();
  screen.asks = false;
  screen.aside = false;
  startScreenAskRequests();
});

it("answers from the screen once what the terminal sent is drawn", async () => {
  let drawn = () => {};
  screen.sessions.set("t1", { term: { write: (_data: string, done: () => void) => (drawn = done) } });
  bridge.heard({ request: 7, terminalId: "t1" });
  await Promise.resolve();
  expect(bridge.AnswerTabRequest).not.toHaveBeenCalled();

  screen.asks = true;
  drawn();
  await vi.waitFor(() => expect(bridge.AnswerTabRequest).toHaveBeenCalledWith(7, true));
});

it("says no for a terminal this window doesn't draw", async () => {
  screen.asks = true;
  bridge.heard({ request: 8, terminalId: "gone" });
  await vi.waitFor(() => expect(bridge.AnswerTabRequest).toHaveBeenCalledWith(8, false));
});

it("answers for a question asked beside the message box when that is what lpm wants", async () => {
  screen.sessions.set("t1", { term: { write: (_data: string, done: () => void) => done() } });
  screen.aside = true;
  bridge.heard({ request: 9, terminalId: "t1" });
  await vi.waitFor(() => expect(bridge.AnswerTabRequest).toHaveBeenCalledWith(9, false));
  bridge.heard({ request: 10, terminalId: "t1", aside: true });
  await vi.waitFor(() => expect(bridge.AnswerTabRequest).toHaveBeenCalledWith(10, true));
});

it("gives the question itself, and only from the window that draws it", async () => {
  startScreenQuestionRequests();
  screen.question = { question: "Which color?", details: [], options: [] };
  bridge.heard({ request: 11, terminalId: "elsewhere" });
  screen.sessions.set("t1", { term: { write: (_data: string, done: () => void) => done() } });
  bridge.heard({ request: 12, terminalId: "t1" });
  await vi.waitFor(() => expect(bridge.AnswerTabRequest).toHaveBeenCalledWith(12, screen.question));
  expect(bridge.AnswerTabRequest).toHaveBeenCalledOnce();
});
