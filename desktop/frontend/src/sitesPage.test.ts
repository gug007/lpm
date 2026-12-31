import { describe, expect, it } from "vitest";
import type { PeerClient } from "./peer/usePeerState";
import { prefixName } from "./peer/markers";
import { hasSitesPage } from "./sitesPage";

const peer = (slug: string, os: string) => ({ slug, platform: os, os }) as unknown as PeerClient;

describe("hasSitesPage", () => {
  const peers = [peer("aaaaaaaa", "linux"), peer("bbbbbbbb", "macos")];

  it("is for projects whose logins are kept here", () => {
    expect(hasSitesPage("web", false, peers)).toBe(true);
    expect(hasSitesPage("web", true, peers), "an SSH project").toBe(false);
    expect(hasSitesPage(prefixName("aaaaaaaa", "web"), false, peers), "a server's").toBe(true);
    expect(hasSitesPage(prefixName("bbbbbbbb", "web"), false, peers), "a paired Mac's").toBe(false);
    expect(hasSitesPage(prefixName("cccccccc", "web"), false, peers), "one gone").toBe(false);
  });
});
