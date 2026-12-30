import { beforeEach, describe, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({ mode: "off", endsAt: null as number | null, set: vi.fn() }));
vi.mock("../../bridge/commands", () => ({
  KeepAwakeState: async () => ({
    mode: world.mode,
    endsIn: world.endsAt === null ? null : world.endsAt - Date.now(),
    power: world.mode === "off" ? "idle" : "awake",
  }),
  KeepAwakeSet: world.set,
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../notifications/toast", () => ({ toast: { warning: vi.fn(), error: vi.fn() } }));

import { useSendLater, type ScheduledPrompt } from "../store/sendLater";
import { keepAwakeFor, useLimitAwake } from "./limitAwake";
import { HOUR, MINUTE } from "./time";

const at = () => Date.now() + 3 * HOUR;
const last = () => world.set.mock.lastCall;
const waits = (id: string, dueAt = at()) => ({ id, state: "scheduled", dueAt }) as ScheduledPrompt;

/** Keep awake started for `s1`, which waits alone on the schedule. */
async function start() {
  useSendLater.setState({ items: [waits("s1")] });
  await keepAwakeFor("s1", at());
}

/** The schedule without `s1`, as after it was canceled anywhere. */
async function off(items: ScheduledPrompt[] = []) {
  useSendLater.setState({ items });
  await new Promise((r) => setTimeout(r));
}

beforeEach(() => {
  Object.assign(world, { mode: "off", endsAt: null });
  world.set.mockReset();
  world.set.mockImplementation(async (mode: string, minutes?: number) => {
    const end = Date.now() + (minutes ?? 0) * MINUTE;
    if (mode === "atLeast" && world.mode !== "always") {
      world.endsAt = Math.max(world.endsAt ?? 0, end);
      world.mode = "timed";
    } else if (mode !== "atLeast") {
      world.mode = mode;
      world.endsAt = mode === "timed" ? end : null;
    }
    return { mode: world.mode, endsIn: world.endsAt && world.endsAt - Date.now(), power: "awake" };
  });
  useLimitAwake.setState({ held: {} });
  useSendLater.setState({ items: [], holds: {} });
});

describe("Keep awake for a limit's reset", () => {
  it("starts the same timed Keep awake as Send later", async () => {
    await keepAwakeFor("s1", at());
    expect(world.set).toHaveBeenCalledWith("atLeast", 185);
    expect(Object.keys(useLimitAwake.getState().held)).toEqual(["s1"]);
  });

  it("goes back to what it was once the prompt is canceled", async () => {
    await start();
    await off();
    expect(last()).toEqual(["off"]);

    world.mode = "agents";
    await start();
    await off();
    expect(last()).toEqual(["agents"]);

    Object.assign(world, { mode: "timed", endsAt: Date.now() + 50 * MINUTE });
    await start();
    await off();
    expect(last()?.[0]).toBe("timed");
    expect(last()?.[1]).toBeCloseTo(50, -1);
  });

  it("stays on when it was changed since, or another prompt needs it", async () => {
    await start();
    world.mode = "always";
    world.endsAt = null;
    await off();
    expect(world.mode).toBe("always");

    world.mode = "off";
    await start();
    await off([waits("s2")]);
    expect(world.mode).toBe("timed");
  });

  it("stays on for a prompt that went out at its time", async () => {
    await start();
    useSendLater.setState({ items: [waits("s1", Date.now() - 1)] });
    world.set.mockClear();
    await off();
    expect(world.set).not.toHaveBeenCalled();
    expect(useLimitAwake.getState().held).toEqual({});
  });

  it("leaves Keep awake alone when the bar never started it", async () => {
    useSendLater.setState({ items: [waits("s1")] });
    await off();
    expect(world.set).not.toHaveBeenCalled();
  });
});
