// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { fitTitle } from "./titleFit";

// What each part of a title laid out by hand takes, and what is left once it
// has been given up.
const PARTS = {
  "no-machine": [70, 0],
  "icon-button": [70, 26],
  "no-host": [60, 0],
  "tag-button": [0, -26],
  "no-ssh": [50, 0],
} as const;
const NAME = { "": 300, "short-name": 124, "any-name": 40 };

function title(room: number, trouble: boolean): HTMLElement {
  const el = document.createElement("h1");
  if (trouble) el.setAttribute("data-trouble", "");
  const needs = () => {
    const gave = (part: string) => el.hasAttribute(`data-${part}`);
    const parts = Object.entries(PARTS).map(([part, [whole, left]]) => (gave(part) ? left : whole));
    const name = gave("any-name") ? "any-name" : gave("short-name") ? "short-name" : "";
    return parts.reduce<number>((sum, part) => sum + part, NAME[name]);
  };
  Object.defineProperties(el, { clientWidth: { value: room }, scrollWidth: { get: needs } });
  return el;
}

const given = (el: HTMLElement) =>
  el.getAttributeNames().filter((name) => name.startsWith("data-") && name !== "data-trouble").map((n) => n.slice(5)).sort();

function gives(room: number, trouble: boolean): string[] {
  const el = title(room, trouble);
  fitTitle(el);
  return given(el);
}

describe("fitTitle", () => {
  it("gives up nothing where everything fits", () => {
    expect(gives(560, true)).toEqual([]);
    expect(gives(560, false)).toEqual([]);
  });

  it("with trouble to show, drops the computer's name first, then shortens the project's, then the button", () => {
    expect(gives(490, true)).toEqual(["no-machine"]);
    expect(gives(310, true)).toEqual(["no-machine", "short-name"]);
    expect(gives(265, true)).toEqual(["icon-button", "no-machine", "short-name"]);
  });

  it("then drops everything else it can before the project's name goes under its room", () => {
    const rest = ["icon-button", "no-host", "no-machine", "short-name"];
    expect(gives(205, true)).toEqual(rest);
    expect(gives(180, true)).toEqual([...rest, "tag-button"]);
    expect(gives(130, true)).toEqual(["icon-button", "no-host", "no-machine", "no-ssh", "short-name", "tag-button"]);
    expect(gives(80, true)).toEqual(["any-name", "icon-button", "no-host", "no-machine", "no-ssh", "tag-button"]);
  });

  it("while all is well, keeps the computer's name past the end of a long project name", () => {
    expect(gives(490, false)).toEqual(["short-name"]);
    expect(gives(310, false)).toEqual(["no-machine", "short-name"]);
  });

  it("takes back what it gave up once there is room", () => {
    const el = title(560, true);
    el.setAttribute("data-any-name", "");
    el.setAttribute("data-no-machine", "");
    fitTitle(el);
    expect(given(el)).toEqual([]);
  });
});
