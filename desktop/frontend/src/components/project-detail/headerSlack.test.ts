// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { headerSlack } from "./headerSlack";
import { fitTitle } from "./titleFit";

const GAP = 8;
const SHORT = "saas-app";
const LONG = "customer-billing-portal-server";

interface Title {
  name?: { text: string; width: number };
  machine?: number;
  host?: number;
  state?: number;
  button?: number;
}

// A header's title laid out by hand, in the room its row leaves it: each part's
// width whole, and what is left once the title has given it up.
function rowOf({ name, machine, host, state = 0, button = 0 }: Title, room = Infinity) {
  const row = document.createElement("div");
  const title = document.createElement("h1");
  title.setAttribute("data-title", "");
  if (state) title.setAttribute("data-trouble", "");
  row.append(title);
  const gave = (part: string) => title.hasAttribute(`data-${part}`);
  const sized = (el: HTMLElement, width: () => number, left: () => number = () => 0) => {
    el.getBoundingClientRect = () => ({ left: left(), right: left() + width(), width: width() }) as DOMRect;
    return el;
  };
  const part = (attribute: string, width: () => number, text = "") => {
    const el = document.createElement("span");
    if (attribute) el.setAttribute(attribute, "");
    el.textContent = text;
    return sized(el, width);
  };

  const widths: (() => number)[] = [];
  const add = (el: HTMLElement, width: () => number) => {
    const at = widths.length;
    title.append(sized(el, width, () => widths.slice(0, at).reduce((sum, w) => sum + w() + GAP, 0)));
    widths.push(width);
  };
  if (name) {
    const width = () => (gave("short-name") && name.text === LONG ? 124 : name.width);
    const el = part("data-project-name", width, name.text);
    add(el, width);
  }
  const machineWidth = () => (gave("no-machine") ? 0 : (machine ?? 0));
  const buttonWidth = () => (button && gave("icon-button") ? 34 : button);
  if (machine) {
    const tag = document.createElement("span");
    tag.append(part("data-machine-name", machineWidth));
    if (state) tag.append(part("data-extra", () => state), part("data-extra", buttonWidth));
    add(tag, () => 28 + machineWidth() + state + buttonWidth());
  }
  if (host) add(document.createElement("span"), () => 40 + (gave("no-host") ? 0 : host));

  const needs = () => widths.reduce((sum, w) => sum + w(), 0) + GAP * Math.max(0, widths.length - 1);
  Object.defineProperties(title, { clientWidth: { get: () => Math.min(room, needs()) }, scrollWidth: { get: needs } });
  sized(title, () => Math.min(room, needs()));
  fitTitle(title);
  // The title's own width and what is added to it: what the row is decided by.
  return { row, title, counted: () => title.getBoundingClientRect().width + headerSlack(row, true) };
}

describe("headerSlack", () => {
  it("adds nothing for a project on this computer", () => {
    expect(headerSlack(rowOf({ name: { text: LONG, width: 300 } }, 124).row, false)).toBe(0);
  });

  it("keeps room for the state and its button, less the computer's name they replace", () => {
    const { row } = rowOf({ name: { text: SHORT, width: 82 }, machine: 62 });
    expect(headerSlack(row, true)).toBe(84 + 34 - 62);
  });

  it("counts on a long project name shortening, never a short one", () => {
    expect(headerSlack(rowOf({ name: { text: LONG, width: 300 }, machine: 62 }).row, true)).toBe(0);
    expect(headerSlack(rowOf({ name: { text: "wide-names", width: 180 }, machine: 62 }).row, true)).toBe(56);
  });

  it.each([Infinity, 300, 250, 230, 180, 120])(
    "counts the same once a computer goes quiet, with %s px for the title",
    (room) => {
      for (const name of [{ text: SHORT, width: 82 }, { text: LONG, width: 300 }]) {
        for (const host of [undefined, 48]) {
          const calm = rowOf({ name, machine: 62, host }).counted();
          const quiet = rowOf({ name, machine: 62, host, state: 92, button: 83 }, room);
          expect(quiet.counted()).toBe(calm);
        }
      }
    },
  );

  it("leaves the title as it found it", () => {
    const { row, title } = rowOf({ name: { text: LONG, width: 300 }, machine: 62, state: 92, button: 83 }, 290);
    const before = title.getAttributeNames();
    expect(before).toContain("data-short-name");
    headerSlack(row, true);
    expect([...title.getAttributeNames()].sort()).toEqual([...before].sort());
  });

  it("keeps room for the whole tag where the header hides the name", () => {
    expect(headerSlack(rowOf({}).row, true)).toBe(84 + 34 + 28);
  });
});
