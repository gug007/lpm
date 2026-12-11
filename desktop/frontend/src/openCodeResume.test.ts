import { describe, expect, it } from "vitest";
import { buildOpenCodeResumeCmd } from "./openCodeResume";

describe("buildOpenCodeResumeCmd", () => {
  it("opens the session with the tab's own program and environment", () => {
    expect(buildOpenCodeResumeCmd(undefined, "ses_1")).toBe("opencode --session ses_1");
    expect(buildOpenCodeResumeCmd("npm run agent", "ses_1")).toBe("opencode --session ses_1");
    expect(buildOpenCodeResumeCmd("FOO=bar /opt/bin/opencode --prompt 'do it'", "ses_1")).toBe(
      "FOO=bar /opt/bin/opencode --session ses_1",
    );
  });

  it("changes the session of a command that already names one", () => {
    expect(buildOpenCodeResumeCmd("opencode --session ses_1 --agent plan", "ses_2")).toBe(
      "opencode --session ses_2 --agent plan",
    );
    expect(buildOpenCodeResumeCmd("opencode -s ses_1", "ses_2")).toBe("opencode -s ses_2");
    expect(buildOpenCodeResumeCmd("opencode --session", "ses_2")).toBe("opencode --session ses_2");
  });
});
