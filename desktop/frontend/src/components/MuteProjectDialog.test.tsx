// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MINUTE } from "../sendLater/time";

const muteProject = vi.hoisted(() => vi.fn());
vi.mock("../projectNotifyActions", () => ({ muteProject }));
vi.mock("../store/overlay", () => ({ useOverlay: () => {} }));

import { MuteProjectDialog } from "./MuteProjectDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date(2026, 5, 10, 14, 0, 0).getTime();
const request = { name: "payments-api", label: "payments-api" };
const onClose = vi.fn();
let root: Root;

const button = (label: RegExp) =>
  [...document.querySelectorAll("button")].find((b) => label.test(b.textContent ?? "") || label.test(b.title))!;

async function typeTime(text: string) {
  await act(async () => button(/^Type a time$/).click());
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
  muteProject.mockClear();
  onClose.mockClear();
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<MuteProjectDialog request={request} onClose={onClose} />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("MuteProjectDialog", () => {
  it("mutes for the shortest time it takes, a while after it was typed", async () => {
    await typeTime("5m");
    await act(async () => vi.advanceTimersByTimeAsync(MINUTE));
    await act(async () => button(/^Mute until/).click());
    expect(muteProject).toHaveBeenCalledWith(request, NOW + 5 * MINUTE);
    expect(onClose).toHaveBeenCalled();
  });

  it("refuses a time closer than that, and one that has passed since", async () => {
    await typeTime("4m");
    expect(button(/^Pick a time at least 5 min ahead/).disabled).toBe(true);
    await typeTime("5m");
    await act(async () => vi.advanceTimersByTimeAsync(6 * MINUTE));
    expect(button(/^Pick a time at least 5 min ahead/).disabled).toBe(true);
    expect(muteProject).not.toHaveBeenCalled();
  });

  it("mutes for nothing while the typed time can't be read", async () => {
    await typeTime("tomorow 9am");
    expect(button(/^Fix the time first/).disabled).toBe(true);
    expect(document.querySelector<HTMLInputElement>("#send-later-when")!.value).toBe("tomorow 9am");
    expect(muteProject).not.toHaveBeenCalled();
  });
});
