import { describe, expect, it } from "vitest";
import { isColorReport } from "./colorReport";

describe("isColorReport", () => {
  it("knows xterm's own answer about each kind of color", () => {
    for (const color of ["10", "11", "12", "4;1", "4;255"]) {
      expect(isColorReport(`\x1b]${color};rgb:2b2b/2b2b/2b2b\x1b\\`)).toBe(true);
    }
  });

  it("leaves what a person types, pastes and clicks", () => {
    for (const input of ["h", "\r", "\x1b", "\x03", "\x1b[A", "\x1b[<0;3;2M", "]11;rgb:2b2b/2b2b/2b2b", "\x1b[200~]11;rgb:\x1b[201~"]) {
      expect(isColorReport(input)).toBe(false);
    }
  });
});
