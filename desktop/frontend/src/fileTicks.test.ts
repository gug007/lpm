import { describe, expect, it } from "vitest";
import { tickState, toggled, type Read } from "./fileTicks";

const mark = (from: string, to: string) => ({ from, to });

describe("a file's tick", () => {
  it("holds until the file changes, and again once it is back", () => {
    const reads: Read[] = [["head", "v1"]];
    expect(tickState(reads, mark("head", "v1"))).toBe("viewed");
    expect(tickState(reads, mark("head", "v2"))).toBe("changed");
    expect(tickState([], mark("head", "v1"))).toBeNull();
  });

  it("covers the whole file once each part was read", () => {
    const reads: Read[] = [["v1", "v2"], ["head", "v1"]];
    expect(tickState(reads, mark("head", "v2"))).toBe("viewed");
    expect(tickState([["v1", "v2"]], mark("head", "v2"))).toBeNull();
  });

  it("is about what the file was too: a commit starts it over", () => {
    expect(tickState([["head", "v1"]], mark("v1", "v2"))).toBeNull();
  });

  it("reads an added and a deleted file, which have only one side", () => {
    expect(tickState([["", "v1"]], mark("", "v1"))).toBe("viewed");
    expect(tickState([["v1", ""]], mark("v1", ""))).toBe("viewed");
  });

  it("is taken back by a second click, however it was read", () => {
    const whole = toggled([["v1", "v2"], ["head", "v1"]], mark("head", "v2"));
    expect(tickState(whole, mark("head", "v2"))).toBe("changed");
    expect(toggled([["head", "v1"]], mark("head", "v1"))).toEqual([]);
    expect(toggled([], mark("head", "v1"))).toEqual([["head", "v1"]]);
  });
});
