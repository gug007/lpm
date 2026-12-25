import { describe, expect, it } from "vitest";
import { nearbyMacs } from "./nearbyMacs";
import { machineEntries, nearbyAlone } from "./machineEntries";
import type { DiscoveredPeer } from "./usePeerState";

const mac = (id: string, name = id): DiscoveredPeer => ({ id, name, hosts: [`${id}.local`], port: 8766, dev: false });
const base = { found: [], pairedIds: new Set<string>(), devices: [], request: null, failures: [] };

describe("nearbyMacs", () => {
  it("says on each row how its own request ended", () => {
    const rows = nearbyMacs({
      ...base,
      found: [mac("mini"), mac("air")],
      request: { mac: mac("air"), sas: "123456" },
      failures: [{ mac: mac("mini"), error: "pairing declined" }],
    });
    expect(rows.map((r) => [r.id, r.waiting, r.sas, r.error])).toEqual([
      ["air", true, "123456", ""],
      ["mini", false, "", "pairing declined"],
    ]);
  });

  it("keeps the row of one that left the network until its answer has been read", () => {
    const failures = [{ mac: mac("mini"), error: "pairing request timed out" }];
    expect(nearbyMacs({ ...base, failures })).toMatchObject([{ id: "mini", seen: false }]);
    expect(nearbyMacs({ ...base, request: { mac: mac("mini"), sas: "" } })).toMatchObject([
      { id: "mini", seen: false, waiting: true },
    ]);
    expect(nearbyMacs(base)).toEqual([]);
  });

  it("leaves out the ones this computer opens already", () => {
    expect(nearbyMacs({ ...base, found: [mac("mini")], pairedIds: new Set(["mini"]) })).toEqual([]);
  });
});

describe("a nearby computer that opens this one", () => {
  const devices = [
    { id: "d1", name: "MacBook Air", hostId: "air" },
    { id: "d2", name: "Mac mini" },
  ];

  it("shares the row of the device with its ID, and splits when it leaves", () => {
    const nearby = nearbyMacs({ ...base, devices, found: [mac("air", "Air renamed")] });
    const entries = machineEntries([], devices, nearby);
    expect(entries.map((e) => [e.key, e.nearby?.id])).toEqual([
      ["device:d1", "air"],
      ["device:d2", undefined],
    ]);
    expect(nearbyAlone(entries, nearby)).toEqual([]);
    expect(machineEntries([], devices, []).every((e) => !e.nearby)).toBe(true);
  });

  it("is never matched by name", () => {
    const nearby = nearbyMacs({ ...base, devices, found: [mac("other", "Mac mini")] });
    const entries = machineEntries([], devices, nearby);
    expect(entries.every((e) => !e.nearby)).toBe(true);
    expect(nearbyAlone(entries, nearby).map((m) => [m.id, m.opensThis])).toEqual([["other", false]]);
  });
});
