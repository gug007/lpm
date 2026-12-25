import { describe, expect, it } from "vitest";
import { parseSshEnvMismatch, parseSshUndeliverable, sshHostOf, sshStatusWarningText } from "./sshEnvMismatch";

describe("an SSH server whose agents can't show their status", () => {
  it("is named, with what is wrong with it", () => {
    const server = { host: "dev@box:2222", hostLabel: "dev@box" };
    expect(parseSshEnvMismatch({ ...server, execHome: "/home/dev", ptyHome: "/root" })).toEqual({
      host: "dev@box:2222",
      label: "dev@box",
      problem: "environment",
    });
    expect(parseSshUndeliverable({ ...server, reason: "tools" })?.problem).toBe("tools");
    expect(parseSshUndeliverable({ hostLabel: "dev@box", reason: "forwarding" })?.host).toBe("dev@box");
    expect(sshHostOf(server)).toBe("dev@box:2222");
  });

  it("is ignored when the event doesn't say", () => {
    expect(parseSshEnvMismatch(null)).toBeNull();
    expect(parseSshEnvMismatch({ hostLabel: "" })).toBeNull();
    expect(parseSshUndeliverable({ hostLabel: "dev@box", reason: "other" })).toBeNull();
    expect(parseSshUndeliverable("dev@box")).toBeNull();
    expect(sshHostOf({ host: 1 })).toBeNull();
  });

  it("says what to do, without internals", () => {
    const text = (problem: "tools" | "forwarding" | "environment") =>
      sshStatusWarningText({ host: "h", label: "deploy@staging", problem });
    expect(text("tools")).toEqual({
      title: "Agents on deploy@staging can't show their status here",
      description: "Install python3 or perl on the server to see when they are working, waiting or done.",
    });
    expect(text("forwarding").description).toContain("StreamLocalForwarding");
    expect(text("environment").description).not.toMatch(/socket|pty|exec|\$HOME/i);
  });
});
