import { describe, expect, it } from "vitest";
import { canReconnect, humanizeError, peerDownCopy, peerFix, peerStatus, rttText } from "./peerStatus";
import { shortStatus } from "./shortStatus";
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

describe("a server lpm updates", () => {
  const refused = { lastError: "Connection refused (os error 61)" };

  it("is updating rather than down, with nothing to press", () => {
    for (const connected of [true, false]) {
      const status = peerStatus(peer({ ...refused, connected, updating: true }));
      expect(status).toMatchObject({ tone: "pending", short: "Updating lpm…", updating: true });
      expect(canReconnect(status)).toBe(false);
      expect(peerDownCopy("build-server", status)).toMatchObject({ title: "Updating lpm on build-server…", fix: null });
    }
    expect(peerStatus(peer(refused)).short).toBe("lpm isn't answering");
  });

  it("carries why its last update failed while it answers", () => {
    const updateError = "curl: (22) error: 404";
    expect(peerStatus(peer({ connected: true, updateError }))).toMatchObject({ tone: "live", updateFailed: updateError });
    expect(peerStatus(peer({ ...refused, updateError })).updateFailed).toBeUndefined();
  });
});

describe("peerStatus", () => {
  it("says when it answered at a new address", () => {
    const link = { health: "ok" as const, rttMs: 12, waitingSecs: null };
    expect(peerStatus(peer({ connected: true, link, foundAt: "192.168.1.57" }))).toMatchObject({
      tone: "live",
      text: "Connected · 12 ms · found at its new address, 192.168.1.57",
      short: "Connected · 12 ms",
    });
  });

  it("reads off, live, and connecting straight off the peer", () => {
    expect(peerStatus(peer({ enabled: false }))).toMatchObject({
      tone: "off",
      text: "Paused · its projects don't show here",
      short: "Paused",
    });
    expect(peerStatus(peer({ connected: true })).tone).toBe("live");
    expect(peerStatus(peer()).tone).toBe("pending");
  });

  it("says how fast a live link is, and when it slows or stops answering", () => {
    const link = (health: "ok" | "slow" | "silent", rttMs: number | null) => ({ health, rttMs, waitingSecs: null });
    expect(peerStatus(peer({ connected: true, link: link("ok", 38) })).text).toBe("Connected · 38 ms");
    expect(peerStatus(peer({ connected: true, link: link("slow", 1400) }))).toEqual({
      tone: "pending",
      text: "Slow · 1.4 s round trip",
      short: "Slow",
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

describe("a server SSH refuses over its identity", () => {
  const staging = { alias: "staging", platform: "linux", sshHost: "staging", tunnel: "down" };
  const raw = "staging doesn't match the identity this computer saved for it. …";
  const changed = peerStatus(
    peer({ ...staging, lastError: raw, sshIdentity: { kind: "changed", command: "ssh-keygen -R staging" } }),
  );

  it("says so in one short line, whatever ssh said", () => {
    expect(changed).toMatchObject({
      tone: "error",
      text: "Not connected: this server's identity changed",
      detail: raw,
    });
    expect(peerFix(changed)).toBe("checkIdentity");
    expect(canReconnect(changed)).toBe(false);
    expect(peerDownCopy("staging", changed).detail).toMatch(/intercepting/);
  });

  it("asks for a look at one with none saved, without the warning", () => {
    const unknown = peerStatus(peer({ ...staging, sshIdentity: { kind: "unknown" } }));
    expect(unknown.text).toBe("Not connected: check this server's identity first");
    expect(peerDownCopy("staging", unknown)).toMatchObject({ fix: "checkIdentity", title: "Check staging's identity" });
  });

  it("is about nothing else that keeps a server away", () => {
    const status = peerStatus(peer({ ...staging, lastError: "staging didn't answer. Check that it's on." }));
    expect(status.identity).toBeUndefined();
    expect(peerFix(status)).toBe("reconnect");
  });
});

describe("shortStatus", () => {
  it("has a few words for each reason, and cuts any other at its first sentence", () => {
    expect(shortStatus("cloud-1 didn't answer. Check that it's on.")).toBe("Not responding");
    expect(shortStatus("Can't be reached from this network")).toBe("Can't be reached");
    expect(shortStatus("No longer authorized — pair again")).toBe("No longer authorized");
    expect(shortStatus("Something odd happened. Try 10.0.0.2 again.")).toBe("Something odd happened");
    expect(shortStatus("Connected · 38 ms")).toBe("Connected · 38 ms");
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
  it("offers resuming a machine paused here", () => {
    const copy = peerDownCopy("Studio", peerStatus(peer({ enabled: false })));
    expect(copy.fix).toBe("turnOn");
    expect(copy.title).toMatch(/^Studio is paused on /);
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
