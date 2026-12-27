import { describe, expect, it } from "vitest";
import { HEADER_BUTTON_PX, headerFolds, TABS_ROOM_PX } from "./useFoldedHeader";

const buttons = 4 * HEADER_BUTTON_PX;
const add = HEADER_BUTTON_PX;
const folds = (room: number, tabs: number, folded = false) => headerFolds({ room, folded, buttons, tabs, add });

describe("headerFolds", () => {
  it("folds the buttons once a short strip no longer fits", () => {
    expect(folds(100 + add, 100)).toBe(false);
    expect(folds(99 + add, 100)).toBe(true);
  });

  it("asks no more room for a long strip than the open tab needs", () => {
    expect(folds(TABS_ROOM_PX + add, 2000)).toBe(false);
    expect(folds(TABS_ROOM_PX + add - 1, 2000)).toBe(true);
  });

  it("brings them back at the width they went at, so it never flips between the two", () => {
    for (let room = 60; room < 320; room++) {
      const folded = folds(room, 110);
      expect(folds(folded ? room + buttons : room, 110, folded)).toBe(folded);
    }
  });
});
