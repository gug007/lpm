import { describe, expect, it } from "vitest";
import { pairingError } from "./pairingError";
import { MACHINE as M } from "../machineWords";

describe("pairingError", () => {
  it("names who declined or didn't answer", () => {
    expect(pairingError("pairing declined", "MacBook Air")).toBe(
      "MacBook Air declined the request.",
    );
    expect(pairingError("pairing declined")).toBe(
      `That ${M.noun} declined the request.`,
    );
    expect(pairingError("own invite")).toBe(
      `That's this ${M.noun}'s own invite. Paste it on the other ${M.noun} instead.`,
    );
    expect(pairingError("pairing request timed out", "MacBook Air")).toBe(
      "MacBook Air didn't answer in time. Try again, and accept it there.",
    );
  });

  it("turns a refused dial into what to check, on every platform", () => {
    const want = `Couldn't reach that ${M.noun}: lpm isn't open there, or Allow control is off.`;
    for (const raw of [
      "could not reach that machine: Connection refused (os error 61)",
      "could not reach that machine: Connection refused (os error 111)",
      "could not reach that machine: No connection could be made because the target machine actively refused it. (os error 10061)",
    ]) {
      expect(pairingError(raw)).toBe(want);
    }
  });

  it("tells a silent machine from one off this network", () => {
    expect(
      pairingError("could not reach that machine: connection timed out"),
    ).toBe(
      `That ${M.noun} didn't answer. It may be asleep or on another network.`,
    );
    expect(
      pairingError(
        "could not reach that machine: No route to host (os error 65)",
      ),
    ).toBe(`That ${M.noun} can't be reached from this network.`);
  });

  it("keeps what it doesn't recognize", () => {
    expect(pairingError("could not reach that machine: tls: bad record")).toBe(
      `Couldn't reach that ${M.noun}: tls: bad record`,
    );
    const refusal =
      "That invite didn't work: its code was mistyped, already used, or replaced by a newer invite.";
    expect(pairingError(refusal)).toBe(refusal);
  });
});
