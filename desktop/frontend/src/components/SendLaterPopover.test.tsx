// @vitest-environment happy-dom
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HOUR, MINUTE } from "../sendLater/time";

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

async function typeTime(text: string) {
  await click(button(/^Type a time$/));
  const input = document.querySelector<HTMLInputElement>("#send-later-when")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
}

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW });
  onPick.mockClear();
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
