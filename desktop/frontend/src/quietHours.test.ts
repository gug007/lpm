import { describe, expect, it } from "vitest";
import { quietEnd } from "./quietHours";

const at = (day: number, hours: number, minutes = 0) => new Date(2026, 11, day, hours, minutes);
const night = { on: true, from: "22:00", to: "08:00" };

describe("quietEnd", () => {
  it("ends a night's quiet on the morning it runs into", () => {
    expect(quietEnd(night, at(29, 22))).toEqual(at(30, 8));
    expect(quietEnd(night, at(30, 7, 59))).toEqual(at(30, 8));
    expect(quietEnd(night, at(30, 8))).toBeNull();
    expect(quietEnd(night, at(29, 21, 59))).toBeNull();
  });

  it("reads hours within one day", () => {
    const lunch = { on: true, from: "12:00", to: "13:30" };
    expect(quietEnd(lunch, at(29, 12, 15))).toEqual(at(29, 13, 30));
    expect(quietEnd(lunch, at(29, 14))).toBeNull();
  });

  it("is never quiet while off, unset or empty", () => {
    expect(quietEnd(undefined, at(29, 23))).toBeNull();
    expect(quietEnd({ ...night, on: false }, at(29, 23))).toBeNull();
    expect(quietEnd({ on: true, from: "09:00", to: "09:00" }, at(29, 9))).toBeNull();
  });
});
