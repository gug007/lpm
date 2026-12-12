import { describe, expect, it } from "vitest";
import { entriesToEvict } from "./entryEviction";

describe("entriesToEvict", () => {
  const order = ["a", "b", "c", "d", "e", "f"];
  const indexOf = (p: string) => order.indexOf(p);

  it("keeps everything under the cap", () => {
    expect(entriesToEvict(["a", "b"], indexOf, 0, 2)).toEqual([]);
  });

  it("lets go of the files farthest from the view first", () => {
    expect(entriesToEvict(order, indexOf, 2, 3).sort()).toEqual(["a", "e", "f"]);
  });

  it("lets go of files no longer listed before any other", () => {
    expect(entriesToEvict(["c", "gone", "d"], indexOf, 0, 2)).toEqual(["gone"]);
  });
});
