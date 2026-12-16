import { beforeEach, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({
  AnswerTabRequest: vi.fn(async (..._args: unknown[]) => {}),
  heard: (_asked: { request: number; terminalId: string }) => {},
}));
const screen = vi.hoisted(() => ({ sessions: new Map<string, unknown>(), asks: false }));
vi.mock("../../bridge/commands", () => ({ AnswerTabRequest: bridge.AnswerTabRequest }));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (_event: string, heard: typeof bridge.heard) => {
    bridge.heard = heard;
    return () => {};
  },
}));
vi.mock("../components/InteractivePane", () => ({ interactiveSessions: screen.sessions }));
vi.mock("./screenAsks", () => ({ screenAsks: () => screen.asks }));

import { startScreenAskRequests } from "./screenAskRequests";

beforeEach(() => {
  bridge.AnswerTabRequest.mockClear();
  screen.sessions.clear();
  screen.asks = false;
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
