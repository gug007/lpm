import { describe, expect, it } from "vitest";
import { parsePorts, portsProblem } from "./actionPorts";

describe("action ports", () => {
  it("takes one port or several", () => {
    expect(portsProblem("")).toBeNull();
    expect(portsProblem(" 3000 ")).toBeNull();
    expect(portsProblem("3000, 3001 65535,")).toBeNull();
    expect(parsePorts("3000, 3001 65535,")).toEqual([3000, 3001, 65535]);
  });

  it.each([":6006", "0", "65536", "30a0", "3000-3005", "3e3", "0x50", "3000, web", "-1", "80.5"])(
    "says so when a part of %s is no port",
    (raw) => {
      expect(portsProblem(raw)).toBe("Port must be 1–65535. Type only the number, like 6006.");
    },
  );
});
