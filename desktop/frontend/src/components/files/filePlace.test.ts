import { describe, expect, it } from "vitest";
import { filePlace } from "./filePlace";

describe("filePlace", () => {
  it("reads a line, and a column after it", () => {
    expect(filePlace("billing.ts:15")).toEqual({ name: "billing.ts", line: 15, col: 1 });
    expect(filePlace(" src/lib/billing.ts:15:9 ")).toEqual({ name: "src/lib/billing.ts", line: 15, col: 9 });
    expect(filePlace("C:\\app\\a.ts:3")).toEqual({ name: "C:\\app\\a.ts", line: 3, col: 1 });
  });

  it("takes a place copied with its closing colon", () => {
    expect(filePlace("billing.ts:15:")).toEqual({ name: "billing.ts", line: 15, col: 1 });
    expect(filePlace("billing.ts:15:9:")).toEqual({ name: "billing.ts", line: 15, col: 9 });
  });

  it("keeps the name while the number is being typed", () => {
    expect(filePlace("billing.ts:")).toEqual({ name: "billing.ts", line: 0, col: 1 });
  });

  it("leaves everything else to the name", () => {
    for (const query of ["billing.ts", "", ":15", "a:b", "12:30pm"]) expect(filePlace(query)).toBeNull();
  });
});
