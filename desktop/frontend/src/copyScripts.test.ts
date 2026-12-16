import { describe, expect, it } from "vitest";
import { isSetupFailure, scriptFailure, scriptsSummary, type CopyScript } from "./copyScripts";

const script = (command = "", held = false): CopyScript => ({ command, repo: held ? command : "", held });

describe("copy scripts", () => {
  it("recaps which scripts copies run", () => {
    expect(scriptsSummary({ setup: script(), cleanup: script() })).toBe("No scripts");
    expect(scriptsSummary({ setup: script("npm ci"), cleanup: script() })).toBe("Setup script");
    expect(scriptsSummary({ setup: script(), cleanup: script("make drop") })).toBe("Cleanup script");
    expect(scriptsSummary({ setup: script("npm ci"), cleanup: script("make drop") })).toBe("Setup and cleanup scripts");
  });

  it("asks first while a repo's script is held", () => {
    expect(scriptsSummary({ setup: script("npm ci", true), cleanup: script("make drop") })).toBe(
      "The repo's scripts need your OK",
    );
  });

  it("splits a failure into what happened and what the script printed", () => {
    const message = "Setup script failed in shop-a1: it exited with code 3\nno such database";
    expect(isSetupFailure(message)).toBe(true);
    expect(isSetupFailure("git: disk full")).toBe(false);
    expect(scriptFailure(message)).toEqual({
      title: "Setup script failed in shop-a1: it exited with code 3",
      details: "no such database",
    });
    expect(scriptFailure("Cleanup script failed in shop-a1: it was stopped").details).toBeUndefined();
  });
});
