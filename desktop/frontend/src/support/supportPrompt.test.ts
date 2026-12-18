import { describe, expect, it } from "vitest";
import { supportPrompt } from "./supportPrompt";

const brief = {
  report: "  The Run button does nothing  ",
  version: "0.7.96",
  platform: "darwin",
  sourceRef: "v0.7.96",
  branch: "support/1234abcd",
};

describe("supportPrompt", () => {
  it("opens with the user's words and says where the copy comes from", () => {
    const prompt = supportPrompt(brief);
    expect(prompt).toContain("version 0.7.96 on darwin");
    expect(prompt).toContain("\nThe Run button does nothing\n");
    expect(prompt).toContain("lpm's own source at v0.7.96, on branch support/1234abcd");
  });

  it("waits for the user before a pull request and keeps their details out of it", () => {
    const prompt = supportPrompt(brief);
    expect(prompt).toContain("ask before opening a pull request");
    expect(prompt).toContain("Never put my logs, file paths, project names or this chat in it");
    expect(prompt).toContain("Ask me before reading anything outside this folder");
  });

  it("lists attached pictures by their own marks", () => {
    const prompt = supportPrompt({
      ...brief,
      report: "See [Image #2]",
      images: [{ token: 2, path: "/tmp/shot.png" }],
    });
    expect(prompt).toContain("[Image #2]: /tmp/shot.png");
    expect(supportPrompt(brief)).not.toContain("What I attached");
  });

  it("lists attachments by what they are", () => {
    const prompt = supportPrompt({
      ...brief,
      attachments: [
        { id: "a", kind: "log", label: "lpm log · 12 lines, reviewed", path: "/s/log.txt" },
        { id: "b", kind: "screenshot", label: "Screenshot of lpm", path: "/s/shot.png" },
      ],
    });
    expect(prompt).toContain("What I attached, yours to read:");
    expect(prompt).toContain("Lines from lpm's log, which I reviewed: /s/log.txt");
    expect(prompt).toContain("A screenshot of lpm: /s/shot.png");
  });

  it("names a build that isn't a release", () => {
    expect(supportPrompt({ ...brief, version: "", platform: "" })).toContain("version dev on this computer");
  });
});
