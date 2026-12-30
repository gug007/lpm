import { describe, expect, it } from "vitest";
import { MACHINE as M } from "../machineWords";
import { cancelledText } from "./useHostInvite";
import { deviceStatus } from "./deviceStatus";

describe("cancelledText", () => {
  it("always says how Allow control ended up", () => {
    expect(cancelledText(true, false)).toBe("Invite cancelled. Allow control is off again.");
    expect(cancelledText(true, true)).toContain("Allow control is still on");
    expect(cancelledText(false, true)).toBe("That invite was already used, cancelled or out of time. Allow control is on.");
    expect(cancelledText(false, false)).toContain("Allow control is off.");
  });
});

describe("deviceStatus", () => {
  it("fits what this computer lets it do now", () => {
    expect(deviceStatus({ hostEnabled: false, nearby: true })).toBe(
      `Can open ${M.thisMachine} once Allow control is on · nearby on this network`,
    );
    expect(deviceStatus({ hostEnabled: true, nearby: false })).toBe(
      `Can open ${M.thisMachine}'s projects from over there`,
    );
    expect(deviceStatus({ hostEnabled: true, connected: true, nearby: false })).toBe(
      `Connected now · can open ${M.thisMachine}'s projects`,
    );
  });
});
