import { describe, expect, it } from "vitest";
import { isFull, isNearlyFull, isStorageFull, storageFullListener } from "./storageFull";

describe("isStorageFull", () => {
  it("knows a full disk however the refusal is worded", () => {
    const refusals = [
      'No space left on device (os error 28) at path "/Users/alice/.lpm/.tmps1Msgr"',
      new Error("There is not enough space on the disk. (os error 112)"),
      "Disk quota exceeded (os error 69)",
      new Error("database or disk is full"),
      "Could not add the zone: write /srv/app/.lpm.yml: no space left on device",
    ];
    for (const reason of refusals) expect(isStorageFull(reason)).toBe(true);
  });

  it("leaves every other failure alone", () => {
    const others = ["Permission denied (os error 13)", new Error("boom"), "Host is down (os error 112)", undefined, 28];
    for (const reason of others) expect(isStorageFull(reason)).toBe(false);
  });
});

describe("storageFullListener", () => {
  const LINE = "\r\nerror: failed to write target/debug/app: No space left on device (os error 28)\r\n";

  it("hears it in one piece of output, however much comes with it", () => {
    const says = storageFullListener();
    expect(says("   Compiling serde v1.0.219\r\n".repeat(2000))).toBe(false);
    expect(says("x".repeat(40_000) + LINE + "y".repeat(20_000))).toBe(true);
  });

  it("hears it wherever two pieces split it", () => {
    for (let at = 1; at < LINE.length; at++) {
      const says = storageFullListener();
      expect([says(LINE.slice(0, at)), says(LINE.slice(at))]).toContain(true);
    }
  });

  it("hears it a character at a time", () => {
    const says = storageFullListener();
    expect([...LINE].map((c) => says(c))).toContain(true);
  });

  it("says it once for one line", () => {
    const says = storageFullListener();
    says(LINE + "a prompt longer than the message itself $ ");
    expect(says("next\r\n")).toBe(false);
  });

  it("keeps two terminals apart", () => {
    const [a, b] = [storageFullListener(), storageFullListener()];
    a("No space left ");
    expect(b("on device")).toBe(false);
  });
});

describe("isNearlyFull", () => {
  const GB = 1e9;
  const disk = (free: number, total: number) => ({ free: free * GB, total: total * GB, clones: false });

  it("is under 20 GB, or a tenth of a small disk", () => {
    expect(isNearlyFull(disk(19, 1000))).toBe(true);
    expect(isNearlyFull(disk(21, 1000))).toBe(false);
    expect(isNearlyFull(disk(5, 64))).toBe(true);
    expect(isNearlyFull(disk(7, 64))).toBe(false);
    expect(isNearlyFull(disk(0, 0))).toBe(false);
  });

  it("is full when as good as nothing is left", () => {
    expect(isFull(disk(0.4, 1000))).toBe(true);
    expect(isFull(disk(3, 1000))).toBe(false);
  });
});
