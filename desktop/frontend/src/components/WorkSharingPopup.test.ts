import { expect, it } from "vitest";
import { besideMenu } from "./WorkSharingPopup";

it("puts the output beside the menu, on the side that has room, or over it", () => {
  expect(besideMenu(300, 372, 1400)).toEqual({ left: 380 });
  expect(besideMenu(1000, 372, 1400)).toEqual({ right: 380 });
  expect(besideMenu(100, 372, 600)).toEqual({ left: 0 });
});
