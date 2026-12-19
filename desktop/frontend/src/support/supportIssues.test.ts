import { describe, expect, it, vi } from "vitest";

vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn() }));
vi.mock("../notifications/toast", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

import type { SupportChat } from "./supportChatStore";
import { fixIssue, reportDetails } from "./supportIssues";

const chat: SupportChat = {
  id: "c",
  report: "Port 3000 stays taken after stopping a project",
  images: [],
  attachments: [],
  cli: "claude",
  model: "",
  effort: "",
  phase: "chatting",
  version: "1.2.3",
  platform: "macOS 15",
};

describe("support issues", () => {
  it("adds the version to the user's details", () => {
    expect(reportDetails(chat)).toBe("Port 3000 stays taken after stopping a project\n\n---\nlpm 1.2.3 · macOS 15");
  });

  it("carries a small fix in the issue itself", () => {
    const { url, paste } = fixIssue(chat, "Free the port on stop", "diff --git a/x b/x\n+fixed\n");
    expect(paste).toBe(false);
    const body = new URL(url).searchParams.get("body") ?? "";
    expect(body).toContain("```diff\ndiff --git a/x b/x\n+fixed\n```");
    expect(new URL(url).searchParams.get("title")).toBe("Free the port on stop");
  });

  it("leaves a place to paste a fix too long for a link", () => {
    const { url, paste } = fixIssue(chat, "", "+line\n".repeat(3000));
    expect(paste).toBe(true);
    expect(url.length).toBeLessThan(7500);
    expect(new URL(url).searchParams.get("body")).toContain("Paste the fix here");
  });
});
