import { describe, expect, it } from "vitest";
import { linkTrouble } from "./linkTrouble";
import type { PeerClient } from "./usePeerState";

const peer = (over: Partial<PeerClient> = {}): PeerClient => ({
  slug: "aaaaaaaa",
  alias: "Mac Studio",
  host: "10.0.0.2",
  port: 8766,
  enabled: true,
  connected: true,
  ...over,
});

describe("linkTrouble", () => {
  it("says nothing while all is well, or once the link is gone", () => {
    expect(linkTrouble(undefined, "Mac Studio")).toBeNull();
    expect(linkTrouble(peer({ link: { health: "ok", rttMs: 20, waitingSecs: 0 } }), "Mac Studio")).toBeNull();
    const dropped = peer({ connected: false, link: { health: "silent", rttMs: null, waitingSecs: 9 } });
    expect(linkTrouble(dropped, "Mac Studio")).toBeNull();
  });

  it("names a quiet or slow link in a word, and what it means whole", () => {
    const silent = linkTrouble(peer({ link: { health: "silent", rttMs: null, waitingSecs: 9 } }), "Mac Studio");
    expect(silent?.status.short).toBe("Not responding");
    expect(silent?.why).toContain("lpm reconnects after a minute of silence");
    const slow = linkTrouble(peer({ link: { health: "slow", rttMs: 1800, waitingSecs: 0 } }), "Mac Studio");
    expect(slow?.status.short).toBe("Slow");
    expect(slow?.why).toBe("The link to Mac Studio is slow (1.8 s round trip), so its terminals may lag.");
  });
});
