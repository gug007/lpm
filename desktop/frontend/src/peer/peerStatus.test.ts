import { describe, expect, it } from "vitest";
import { humanizeError, peerDownCopy, peerStatus, rttText } from "./peerStatus";
import type { PeerClient } from "./usePeerState";

const peer = (over: Partial<PeerClient> = {}): PeerClient => ({
  slug: "abcd1234",
  alias: "Studio",
  host: "10.0.0.2",
  port: 8766,
  enabled: true,
  connected: false,
  ...over,
});

describe("humanizeError", () => {
  it("says what an OS error means for the other machine", () => {
    expect(humanizeError("Operation timed out (os error 60)")).toMatch(/Not responding/);
    expect(humanizeError("Connection refused (os error 61)")).toMatch(/lpm may not be running/);
    expect(
      humanizeError(
        "No connection could be made because the target machine actively refused it. (os error 10061)",
      ),
    ).toMatch(/lpm may not be running/);
    expect(humanizeError("Connection timed out (os error 110)")).toMatch(/Not responding/);
    expect(humanizeError("No route to host (os error 65)")).toMatch(/network/);
  });

  it("keeps anything it doesn't recognize verbatim", () => {
    expect(humanizeError("weird failure 1234")).toBe("weird failure 1234");
  });
});

describe("peerStatus", () => {
  it("reads off, live, and connecting straight off the peer", () => {
    expect(peerStatus(peer({ enabled: false })).text).toBe("Off");
    expect(peerStatus(peer({ connected: true })).tone).toBe("live");
    expect(peerStatus(peer()).tone).toBe("pending");
  });

  it("says how fast a live link is, and when it slows or stops answering", () => {
    const link = (health: "ok" | "slow" | "silent", rttMs: number | null) => ({ health, rttMs, waitingSecs: null });
    expect(peerStatus(peer({ connected: true, link: link("ok", 38) })).text).toBe("Connected · 38 ms");
    expect(peerStatus(peer({ connected: true, link: link("slow", 1400) }))).toEqual({
      tone: "pending",
      text: "Slow · 1.4 s round trip",
      detail: "",
    });
    const silent = peerStatus(peer({ connected: true, link: link("silent", 40) }));
    expect(silent).toMatchObject({ tone: "pending", text: "Not responding", reconnect: true });
    expect(peerStatus(peer({ connected: false, link: link("silent", 40) })).reconnect).toBeUndefined();
    expect(rttText(999)).toBe("999 ms");
  });

  it("says when the connection runs over Tailscale", () => {
    expect(peerStatus(peer({ connected: true, overTailscale: true })).text).toBe("Connected over Tailscale");
    expect(peerStatus(peer({ connected: true, overTailscale: false })).text).toBe("Connected");
  });

  it("keeps the raw error as the tooltip behind a rewritten one", () => {
    const s = peerStatus(peer({ lastError: "Operation timed out (os error 60)" }));
    expect(s.tone).toBe("error");
    expect(s.detail).toBe("Operation timed out (os error 60)");
    expect(s.text).not.toBe(s.detail);
  });

  // A dead forward and a dead host look identical and are fixed differently.
  it("blames the tunnel only while the tunnel is what's wrong", () => {
    expect(peerStatus(peer({ sshHost: "srv", tunnel: "connecting" })).text).toMatch(/over SSH/);
    expect(peerStatus(peer({ sshHost: "srv", tunnel: "up" })).text).toBe("Connecting…");
  });
});

describe("waking", () => {
  const asleep = { canWake: true, lastError: "Operation timed out (os error 60)" };

  it("is offered while the computer may only be asleep", () => {
    expect(peerStatus(peer(asleep)).wake).toBe("offer");
    expect(peerStatus(peer({ canWake: true })).wake).toBe("offer");
    expect(peerStatus(peer({ ...asleep, lastError: "Host is down (os error 64)" })).wake).toBe("offer");
    expect(peerStatus(peer({ ...asleep, canWake: false })).wake).toBeUndefined();
  });

  it("isn't offered to one that answers, if only to refuse", () => {
    for (const lastError of ["Connection refused (os error 61)", "401 Unauthorized", "certificate mismatch"]) {
      expect(peerStatus(peer({ canWake: true, lastError })).wake).toBeUndefined();
    }
    expect(peerStatus(peer({ canWake: true, connected: true })).wake).toBeUndefined();
  });

  it("says it is being woken whatever the dials meanwhile come to", () => {
    const status = peerStatus(peer({ ...asleep, waking: true }));
    expect(status).toMatchObject({ tone: "pending", wake: "waking" });
    expect(peerDownCopy("Studio", status)).toMatchObject({ fix: "reconnect", detail: expect.stringMatching(/up to a minute/) });
  });

  it("says why a minute may not have been enough, and offers it again", () => {
    const failed = peerStatus(peer({ ...asleep, wakeFailed: true, platform: "macos" }));
    expect(failed).toMatchObject({ tone: "error", wake: "failed" });
    expect(peerDownCopy("Studio", failed).detail).toMatch(/Wake for network access/);
    expect(peerDownCopy("Studio", peerStatus(peer({ ...asleep, wakeFailed: true, platform: "linux" }))).detail).toMatch(
      /network card/,
    );
  });
});

describe("peerDownCopy", () => {
  it("offers turning it on for a machine turned off here", () => {
    const copy = peerDownCopy("Studio", peerStatus(peer({ enabled: false })));
    expect(copy.fix).toBe("turnOn");
    expect(copy.title).toMatch(/^Studio is turned off on /);
  });

  it("offers pairing again once the machine no longer accepts this one", () => {
    const copy = peerDownCopy("Studio", peerStatus(peer({ lastError: "401 Unauthorized" })));
    expect(copy.fix).toBe("pairAgain");
    expect(copy.detail).toMatch(/Pair again/);
  });

  it("offers a reconnect for anything a retry can fix", () => {
    expect(peerDownCopy("Studio", peerStatus(peer({ lastError: "Operation timed out (os error 60)" }))).fix).toBe(
      "reconnect",
    );
    expect(peerDownCopy("Studio", null)).toEqual({ title: "Studio disconnected", detail: "Reconnecting…", fix: "reconnect" });
  });

  it("doesn't double the full stop of a reason that is a whole sentence", () => {
    const status = peerStatus(peer({ lastError: "Studio didn't answer. Check that it's on." }));
    expect(peerDownCopy("Studio", status).detail).toBe("Studio didn't answer. Check that it's on. Trying again…");
  });
});
