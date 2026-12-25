import { describe, expect, it } from "vitest";
import { isShellAtPrompt, shellReports } from "./shellCommand";

describe("isShellAtPrompt", () => {
  it("tells a shell at its prompt from a running program", () => {
    expect(isShellAtPrompt("-zsh")).toBe(true);
    expect(isShellAtPrompt("login")).toBe(true);
    expect(isShellAtPrompt("/bin/bash -l")).toBe(true);
    expect(isShellAtPrompt("C:\\Program Files\\Git\\usr\\bin\\bash.exe --login -i")).toBe(true);
    expect(isShellAtPrompt("vim notes.md")).toBe(false);
    expect(isShellAtPrompt("node /usr/local/bin/claude")).toBe(false);
    expect(isShellAtPrompt("")).toBe(false);
  });
});

describe("shellReports", () => {
  it("knows the shells that say when they run a command", () => {
    const shells = ["-zsh", "/bin/bash -l", "C:\\Program Files\\Git\\usr\\bin\\bash.exe --login -i"];
    expect(shells.map(shellReports)).toEqual([true, true, true]);
    expect(["-fish", "nu", "pwsh -NoLogo", "powershell.exe", "login", "vim"].some(shellReports)).toBe(false);
  });
});
