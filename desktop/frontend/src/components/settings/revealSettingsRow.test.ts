// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { revealSettingsRow } from "./revealSettingsRow";

const row = (id: string) => {
  const el = document.createElement("div");
  el.dataset.settingsRow = id;
  document.body.appendChild(el);
  return el;
};
const flashed = () =>
  [...document.querySelectorAll<HTMLElement>(".settings-search-flash")].map((el) => el.dataset.settingsRow);
const frames = (n: number) => vi.advanceTimersByTime(n * 16);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "setTimeout", "clearTimeout"] });
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe("revealSettingsRow", () => {
  it("lands on the row, even one drawn a moment after its parent", () => {
    row("ai.accounts");
    revealSettingsRow("ai.accountSwitching");
    frames(5);
    expect(flashed()).toEqual([]);
    row("ai.accountSwitching");
    frames(5);
    expect(flashed()).toEqual(["ai.accountSwitching"]);
  });

  it("lands on the nearest row above one that isn't drawn", () => {
    row("tts.enable");
    revealSettingsRow("tts.cloudVoice");
    frames(20);
    expect(flashed()).toEqual(["tts.enable"]);
  });

  it("gives up quietly when nothing of it is on the page", () => {
    row("general.theme");
    revealSettingsRow("general.keepAwakeFloor");
    frames(60);
    expect(flashed()).toEqual([]);
  });

  const opener = (expanded: boolean) => {
    const el = document.createElement("button");
    el.dataset.settingsRow = "connections.addMac";
    el.dataset.settingsOpens = "";
    el.setAttribute("aria-expanded", String(expanded));
    el.onclick = vi.fn();
    document.body.appendChild(el);
    return el;
  };

  it("opens the form a row is the button to, unless it is open already", () => {
    const closed = opener(false);
    revealSettingsRow("connections.addMac");
    frames(5);
    expect(closed.onclick).toHaveBeenCalledTimes(1);

    closed.remove();
    const open = opener(true);
    revealSettingsRow("connections.addMac");
    frames(5);
    expect(open.onclick).not.toHaveBeenCalled();
  });
});
