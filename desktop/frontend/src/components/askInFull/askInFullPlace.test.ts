import { describe, expect, it } from "vitest";
import { askInFullPlace } from "./askInFullPlace";

const view = { width: 1280, height: 800 };

describe("askInFullPlace", () => {
  it("sits beside the sidebar, level with its card", () => {
    expect(askInFullPlace(140, 260, 320, view)).toEqual({ top: 140, left: 266, width: 600 });
  });

  it("moves up to stay whole inside the window, and no higher than its top", () => {
    expect(askInFullPlace(600, 260, 320, view).top).toBe(472);
    expect(askInFullPlace(600, 260, 900, view).top).toBe(8);
  });

  it("gets narrower where there's less room beside the sidebar", () => {
    expect(askInFullPlace(140, 260, 320, { width: 760, height: 800 })).toMatchObject({ left: 266, width: 486 });
  });

  it("lies over the sidebar once it would be too narrow to read", () => {
    expect(askInFullPlace(140, 400, 320, { width: 640, height: 800 })).toMatchObject({ left: 272, width: 360 });
    expect(askInFullPlace(140, 260, 320, { width: 340, height: 800 })).toMatchObject({ left: 8, width: 324 });
  });
});
