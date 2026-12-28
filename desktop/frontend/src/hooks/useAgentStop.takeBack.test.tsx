// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const PROMPT = "fix the typo in readme";
const REDRAWS_MS = 40;
const claude = vi.hoisted(() => ({ box: null as string | null, escs: 0, stops: 0 }));
const insertComposerText = vi.hoisted(() => vi.fn());
vi.mock("../conversation/agentScreen", () => {
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  return {
    screenRows: () => [],
    heldInput: () => claude.box,
    sleep,
    until: async <T,>(read: () => T | null | undefined | false, within: number) => {
      const end = Date.now() + within;
      for (;;) {
        const value = read();
        if (value) return value;
        if (Date.now() > end) return null;
        await sleep(60);
      }
    },
  };
});
vi.mock("../terminal-io", () => ({
  sendTerminalInput: async () => {
    claude.escs += 1;
    if (claude.escs % 2 === 0) setTimeout(() => (claude.box = null), REDRAWS_MS);
  },
}));
vi.mock("../agentStop", () => ({ stopAgent: () => (claude.stops += 1) }));
vi.mock("../components/InteractivePane", () => ({ interactivePaneOutputAt: () => performance.now() }));
vi.mock("../conversation/ownAnswer", () => ({ handBackOwnAnswer: () => false, forgetOwnAnswers: vi.fn() }));
vi.mock("../store/composerDrafts", () => ({ insertComposerText }));

import { takeBackPrompt } from "../conversation/takeBack";
import { useAgentStop } from "./useAgentStop";

const sent = { text: PROMPT, images: {} };
let root: Root;
let stop: ReturnType<typeof useAgentStop>;

function Harness({ working }: { working: boolean }) {
  stop = useAgentStop("t1", "h1", working, true, "claude");
  return null;
}

const render = (working: boolean) => act(() => root.render(<Harness working={working} />));
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const landsIn = (ms: number) => void setTimeout(() => (claude.box = PROMPT), ms);

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(claude, { box: null, escs: 0, stops: 0 });
  insertComposerText.mockReset();
  root = createRoot(document.createElement("div"));
  render(true);
  stop.sent(sent);
});

afterEach(async () => {
  render(false);
  await wait(20_000);
  act(() => root.unmount());
  vi.useRealTimers();
});

describe("a Stop pressed again while the first still lands", () => {
  it.each([2600, 2650, 2700, 5000])("brings the prompt back once when it returns after %i ms", async (ms) => {
    landsIn(ms);
    act(() => stop.stop());
    await wait(2550);
    act(() => stop.stop());
    await wait(4000);
    expect(claude.stops).toBe(2);
    expect(insertComposerText.mock.calls).toEqual([["t1", "h1", PROMPT, true, {}]]);
    expect(claude.escs).toBe(2);
    expect(claude.box).toBeNull();
  });

  it.each([2505, 2565, 2625, 2685])("leaves a prompt the first is taking out to it, pressed at %i ms", async (again) => {
    landsIn(2500);
    act(() => stop.stop());
    await wait(again);
    act(() => stop.stop());
    await wait(4000);
    expect(insertComposerText).toHaveBeenCalledTimes(1);
    expect(claude.escs).toBe(2);
  });

  it("looks as long for the later one, whose Esc may be what stops it", async () => {
    landsIn(16_000);
    act(() => stop.stop());
    await wait(10_000);
    act(() => stop.stop());
    await wait(8000);
    expect(insertComposerText).toHaveBeenCalledTimes(1);
  });
});

describe("takeBackPrompt", () => {
  it("looks at each terminal on its own", async () => {
    claude.box = PROMPT;
    const backs = Promise.all([takeBackPrompt("t2", sent), takeBackPrompt("t3", sent)]);
    await wait(200);
    await expect(backs).resolves.toEqual([sent, sent]);
  });
});
