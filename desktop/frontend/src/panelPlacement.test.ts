import { describe, expect, it } from "vitest";
import { placePanel } from "./panelPlacement";

const view = { width: 1000, height: 700 };
const field = (top: number) => ({ top, bottom: top + 40, left: 200, right: 800 });

describe("placePanel", () => {
  it("opens under its field while it fits there", () => {
    expect(placePanel(field(100), { height: 300, width: 360, align: "left" }, view)).toEqual({
      position: "fixed",
      top: 148,
      left: 200,
      width: 360,
      maxHeight: 544,
    });
  });

  it("opens above when only that side has room", () => {
    const style = placePanel(field(450), { height: 300, align: "right" }, view);
    expect(style).toMatchObject({ bottom: 258, right: 200, maxHeight: 434 });
    expect(style.top).toBeUndefined();
  });

  it("takes the bigger side, cut to fit, when neither has enough", () => {
    const short = { width: 1000, height: 500 };
    expect(placePanel(field(200), { height: 300, align: "left" }, short)).toMatchObject({ top: 248, maxHeight: 244 });
    expect(placePanel(field(260), { height: 300, align: "left" }, short)).toMatchObject({ bottom: 248, maxHeight: 244 });
  });

  it("stays inside the window sideways", () => {
    const anchor = { top: 10, bottom: 50, left: 900, right: 990 };
    expect(placePanel(anchor, { height: 100, width: 360, align: "left" }, view).left).toBe(632);
  });
});
