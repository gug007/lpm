// @vitest-environment happy-dom
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HOUR, MINUTE } from "../sendLater/time";

const awake = vi.hoisted(() => ({ state: vi.fn(), set: vi.fn(), lid: vi.fn() }));
vi.mock("../../bridge/commands", () => ({
  KeepAwakeState: awake.state,
  KeepAwakeSet: awake.set,
  KeepAwakeSetPrefs: vi.fn(),
  KeepAwakeLid: awake.lid,
  PeerInvoke: vi.fn(),
  PeerState: vi.fn(async () => null),
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../hooks/useLimitReset", () => ({ useLimitReset: () => null }));
vi.mock("../store/overlay", () => ({ useOverlay: () => {} }));

import { SendLaterPopover } from "./SendLaterPopover";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date(2026, 5, 10, 14, 0, 0).getTime();
const onPick = vi.fn();
let root: Root;

const button = (label: RegExp) =>
  [...document.querySelectorAll("button")].find((b) => label.test(b.textContent ?? "") || label.test(b.title))!;
const click = (b: HTMLButtonElement) => act(async () => b.click());
const field = () => document.querySelector<HTMLInputElement>("#send-later-when");
const slider = () => document.querySelector<HTMLElement>("[role=slider]")!;
const press = (el: Element, key: string) =>
  act(async () => void el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));

async function write(text: string) {
  if (!field()) await click(button(/^Type a time$/));
  const input = field()!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function typeTime(text: string) {
  await write(text);
  await press(field()!, "Enter");
}

const KEEP_AWAKE = {
  supported: true,
  screenSupported: true,
  mode: "off",
  active: false,
  agents: 0,
  endsIn: null,
  tailMinutes: 5,
  screen: true,
  battery: true,
  floor: 20,
  power: "idle",
};

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW });
  onPick.mockClear();
  awake.state.mockReset().mockResolvedValue(KEEP_AWAKE);
  awake.set.mockReset().mockResolvedValue({ ...KEEP_AWAKE, mode: "timed", active: true, power: "awake" });
  awake.lid.mockReset().mockResolvedValue({ lid: "none", onPower: true });
  const anchor = document.body.appendChild(document.createElement("div"));
  const anchorRef = createRef<HTMLElement>() as { current: HTMLElement | null };
  anchorRef.current = anchor;
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () =>
    root.render(
      <SendLaterPopover
        anchorRef={anchorRef}
        picker={{ mode: "new", initialAt: NOW + 2 * HOUR, initialRepeatMs: 0, lastUsedAt: null }}
        projectName="storefront"
        agent="claude"
        onPick={onPick}
        onClose={() => {}}
      />,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("SendLaterPopover", () => {
  it("schedules the soonest time it takes, a while after it was typed", async () => {
    await act(async () => vi.advanceTimersByTimeAsync(10_000));
    await typeTime("5m");
    await act(async () => vi.advanceTimersByTimeAsync(2 * MINUTE));
    await click(button(/^Schedule for/));
    expect(onPick).toHaveBeenCalledWith(NOW + 10_000 + 5 * MINUTE, "time", { kind: "delay", ms: 5 * MINUTE }, 0);
  });

  it("refuses a time closer than that, and one that has passed since", async () => {
    await typeTime("2m");
    expect(button(/at least 5 min ahead/).disabled).toBe(true);
    await typeTime("5m");
    await act(async () => vi.advanceTimersByTimeAsync(6 * MINUTE));
    expect(button(/at least 5 min ahead/).disabled).toBe(true);
    expect(onPick).not.toHaveBeenCalled();
  });

  it("keeps words it can't read in the field, and schedules nothing by them", async () => {
    await typeTime("tomorow 9am");
    expect(field()!.value).toBe("tomorow 9am");
    expect(document.body.textContent).toContain("Can't read that time. Try tomorrow 9am");
    expect(button(/^Fix the time first$/).disabled).toBe(true);
    await press(slider(), "Enter");
    expect(onPick).not.toHaveBeenCalled();
    expect(field()!.value).toBe("tomorow 9am");
    await typeTime("tomorrow 9am");
    expect(field()).toBeNull();
    await click(button(/^Schedule for/));
    expect(onPick.mock.calls[0][0]).toBe(new Date(2026, 5, 11, 9).getTime());
  });

  it("reads the words after a pause in typing, not on every key", async () => {
    await write("tomo");
    expect(button(/^Fix the time first$/)).toBeUndefined();
    await act(async () => vi.advanceTimersByTimeAsync(700));
    expect(button(/^Fix the time first$/)).toBeDefined();
    await write("tomorrow 9am");
    expect(button(/^Fix the time first$/)).toBeUndefined();
  });

  it("reads them on leaving the field", async () => {
    await write("nine");
    await act(async () => field()!.blur());
    expect(field()!.value).toBe("nine");
    expect(button(/^Fix the time first$/).disabled).toBe(true);
  });

  it("drops the bad words for a time picked on the line", async () => {
    await typeTime("nine");
    await press(slider(), "ArrowRight");
    expect(field()).toBeNull();
    await click(button(/^Schedule for/));
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it("goes back to the time before when the field is emptied", async () => {
    await typeTime("nine");
    await typeTime("");
    expect(field()).toBeNull();
    await click(button(/^Schedule for/));
    expect(onPick.mock.calls[0][0]).toBe(NOW + 2 * HOUR);
  });

  it("starts Keep awake with the prompt, not before", async () => {
    await click(button(/^Keep awake until then$/));
    expect(awake.set).not.toHaveBeenCalled();
    await click(button(/^Schedule for/));
    expect(awake.set).toHaveBeenCalledWith("atLeast", 125);
  });

  it("leaves Keep awake alone when the time picked in the end is minutes away", async () => {
    await click(button(/^Keep awake until then$/));
    await typeTime("10m");
    await click(button(/^Schedule for/));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(awake.set).not.toHaveBeenCalled();
  });

  it("opens on the repeat an edited prompt had", async () => {
    await act(async () => root.unmount());
    document.body.innerHTML = "";
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () =>
      root.render(
        <SendLaterPopover
          anchorRef={{ current: document.body }}
          picker={{ mode: "new", initialAt: NOW + 2 * HOUR, initialRepeatMs: HOUR, lastUsedAt: null }}
          projectName="storefront"
          agent="claude"
          onPick={onPick}
          onClose={() => {}}
        />,
      ),
    );
    await click(button(/^Schedule for .* then every hour/));
    expect(onPick).toHaveBeenCalledWith(NOW + 2 * HOUR, "time", null, HOUR);
  });
});
