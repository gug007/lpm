import { describe, expect, it } from "vitest";
import type { ScheduledPrompt } from "../store/sendLater";
import { fitLabel, layoutStrip, timeForms } from "./stripLayout";
import { buildScale } from "./timeline";
import { HOUR, MINUTE } from "./time";

const NOW = new Date(2026, 8, 24, 14, 48).getTime();
const scale = buildScale(NOW);

const prompt = (id: string, dueAt: number, state: ScheduledPrompt["state"] = "scheduled"): ScheduledPrompt => ({
  id,
  projectName: "lpm",
  historyKey: "k",
  terminalLabel: "Claude",
  agent: "claude",
  text: id,
  images: {},
  dueAt,
  createdAt: 0,
  state,
  kind: "time",
  force: false,
});

describe("layoutStrip", () => {
  it("puts waiting and missed prompts at now and scheduled ones on the line", () => {
    const groups = layoutStrip(
      [prompt("later", NOW + 2 * HOUR), prompt("waiting", NOW - MINUTE, "due")],
      scale,
      400,
    );
    expect(groups.map((g) => g.items[0].id)).toEqual(["waiting", "later"]);
    expect(groups[0].x).toBe(0);
    expect(groups[1].x).toBeGreaterThan(0);
  });

  it("pins prompts past the line's end to its right edge, together", () => {
    const friday = new Date(2026, 8, 25, 9).getTime() + 24 * HOUR;
    const groups = layoutStrip([prompt("a", friday), prompt("b", friday + HOUR)], scale, 400);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ x: 1, pinned: true });
    expect(groups[0].items.map((i) => i.id)).toEqual(["a", "b"]);
  });

  it("folds a dot at the line's end into the pin there", () => {
    const tomorrow9 = new Date(2026, 8, 25, 9, 50).getTime();
    const sunday = tomorrow9 + 3 * 24 * HOUR;
    const groups = layoutStrip([prompt("a", tomorrow9), prompt("b", sunday)], scale, 400);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ x: 1, pinned: true });
    expect(groups[0].items.map((i) => i.id)).toEqual(["a", "b"]);
  });

  it("folds a dot under the pin's label into the pin", () => {
    const tomorrow9 = new Date(2026, 8, 25, 9).getTime();
    const sunday = tomorrow9 + 3 * 24 * HOUR;
    const groups = layoutStrip(
      [prompt("soon", NOW + HOUR), prompt("a", tomorrow9), prompt("b", sunday)],
      scale,
      640,
    );
    expect(groups.map((g) => g.items.map((i) => i.id))).toEqual([["soon"], ["a", "b"]]);
    expect(groups[1]).toMatchObject({ x: 1, pinned: true });
    expect(groups[0].room).toBeCloseTo((1 - groups[0].x) * 640 - 150);
  });

  it("folds dots too close to tell apart", () => {
    const groups = layoutStrip(
      [prompt("a", NOW + 2 * HOUR), prompt("b", NOW + 2 * HOUR + MINUTE), prompt("c", NOW + 3 * HOUR)],
      scale,
      400,
    );
    expect(groups.map((g) => g.items.length)).toEqual([2, 1]);
    expect(groups[0].room).toBeGreaterThan(0);
  });

  it("turns a label around when the line ends before it does", () => {
    const tomorrow9 = new Date(2026, 8, 25, 9).getTime();
    const [only] = layoutStrip([prompt("a", tomorrow9)], scale, 900);
    expect((1 - only.x) * 900).toBeLessThan(180);
    expect(only).toMatchObject({ pinned: false, flipped: true });
    expect(only.room).toBeCloseTo(only.x * 900);

    const [soon, last] = layoutStrip([prompt("soon", NOW + HOUR), prompt("a", tomorrow9)], scale, 900);
    expect(last).toMatchObject({ flipped: true, room: 180 });
    expect(soon.flipped).toBe(false);
    expect(soon.room).toBeCloseTo((last.x - soon.x) * 900 - 180);
  });

  it("turns the first of two close labels around rather than cutting its time", () => {
    const tomorrow8 = new Date(2026, 8, 25, 8).getTime();
    const [first, second] = layoutStrip([prompt("a", tomorrow8), prompt("b", tomorrow8 + HOUR)], scale, 900);
    expect(first).toMatchObject({ flipped: true });
    expect(second).toMatchObject({ flipped: false });
  });

  it("leaves a label reading forward where it fits, or has no room behind it", () => {
    expect(layoutStrip([prompt("a", NOW + HOUR)], scale, 900)[0].flipped).toBe(false);
    const tomorrow9 = new Date(2026, 8, 25, 9).getTime();
    expect(layoutStrip([prompt("a", tomorrow9)], scale, 80)[0].flipped).toBe(false);
  });

  it("turns a label around in a narrow pane for the clock time alone", () => {
    const tomorrow9 = new Date(2026, 8, 25, 9).getTime();
    expect(layoutStrip([prompt("a", tomorrow9)], scale, 150)[0]).toMatchObject({ flipped: true });
  });

  it("doesn't turn one around over the clock time before it", () => {
    const [first, second] = layoutStrip([prompt("a", NOW + 2 * HOUR), prompt("b", NOW + 4 * HOUR)], scale, 420);
    expect(second.flipped || first.room >= 84).toBe(true);
    expect(first.room).toBeGreaterThanOrEqual(84);
  });
});

describe("a strip label", () => {
  const widthOf = (text: string) => text.length * 6;
  const tomorrow = new Date(2026, 8, 25, 3, 7).getTime();
  const group = (items: ScheduledPrompt[], pinned = false) => ({ items, pinned });
  const label = (room: number, first = true) =>
    fitLabel(timeForms(group([prompt("a", tomorrow)]), first, NOW), "Run the nightly checks", "", room, widthOf);

  it("drops the words first, then the countdown, then the day, and never cuts the clock", () => {
    const clock = timeForms(group([prompt("a", tomorrow)]), false, NOW).at(-1)!;
    const seen: string[] = [];
    for (let room = 500; room >= 0; room--) {
      const fitted = label(room);
      const said = fitted ? `${fitted.when}${fitted.words && " + words"}` : "none";
      if (seen.at(-1) !== said) seen.push(said);
      if (fitted) expect(fitted.when).toContain(clock);
    }
    expect(seen).toEqual([
      `Tomorrow ${clock} · in 12h 19m + words`,
      `Tomorrow ${clock} · in 12h 19m`,
      `Tomorrow ${clock}`,
      clock,
      "none",
    ]);
  });

  it("says how many more a dot holds until only the clock fits", () => {
    const forms = timeForms(group([prompt("a", tomorrow), prompt("b", tomorrow)]), false, NOW);
    expect(forms[0]).toMatch(/^Tomorrow .* \+1$/);
    expect(forms.at(-1)).not.toContain("+1");
  });

  it("has room at the line's end, alone or behind another", () => {
    const sunday = prompt("b", tomorrow + 48 * HOUR);
    for (const [items, width] of [[[sunday], 200], [[prompt("a", NOW + HOUR), sunday], 400]] as const) {
      const pin = layoutStrip([...items], scale, width).at(-1)!;
      const fitted = fitLabel(timeForms(pin, false, NOW), "", "", pin.room, widthOf);
      expect(fitted?.when).toMatch(/^Sun /);
    }
  });

  it("keeps the day of a prompt past the line's end", () => {
    const sunday = tomorrow + 48 * HOUR;
    expect(timeForms(group([prompt("a", sunday)], true), false, NOW)).toEqual([
      expect.stringMatching(/^Sun /),
      expect.stringMatching(/^Sun /),
    ]);
  });

  it("shortens a missed prompt's words down to its time", () => {
    const yesterday = new Date(2026, 8, 23, 18, 56).getTime();
    const forms = timeForms(group([prompt("a", yesterday, "missed")]), true, NOW);
    expect(forms[0]).toMatch(/^Missed · was due Yesterday /);
    for (const form of forms) expect(form).toContain(forms.at(-1));
  });

  it("cuts only a title with no time in it", () => {
    const waiting = timeForms(group([prompt("a", NOW - MINUTE, "due")]), true, NOW);
    expect(fitLabel(waiting, "", "Waiting for Claude to finish", 100, widthOf)).toMatchObject({ cuts: true });
    expect(fitLabel(waiting, "", "Waiting for Claude to finish", 60, widthOf)).toBeNull();
  });
});
