import { describe, expect, it } from "vitest";
import { formatSshTarget, parseSshTarget } from "./sshTarget";

describe("parseSshTarget", () => {
  it("takes what people actually type", () => {
    expect(parseSshTarget("root@10.0.0.5")).toEqual({
      host: "10.0.0.5",
      user: "root",
      port: 0,
      key: "",
    });
  });

  // ssh works without a user (it falls back to its own config), so we should too.
  it("allows a bare host", () => {
    expect(parseSshTarget("build-box")).toEqual({
      host: "build-box",
      user: "",
      port: 0,
      key: "",
    });
  });

  it("pulls a trailing port off", () => {
    expect(parseSshTarget("root@10.0.0.5:2222")).toMatchObject({
      host: "10.0.0.5",
      port: 2222,
    });
  });

  it("keeps an IPv6 address whole", () => {
    expect(parseSshTarget("root@fd7a:115c:a1e0::1")).toEqual({
      host: "fd7a:115c:a1e0::1",
      user: "root",
      port: 0,
      key: "",
    });
    expect(parseSshTarget("2001:db8::a:22")).toMatchObject({ host: "2001:db8::a:22", port: 0 });
    expect(parseSshTarget("ssh -p 2222 root@fd7a:115c:a1e0::1")).toMatchObject({
      host: "fd7a:115c:a1e0::1",
      port: 2222,
    });
  });

  it("takes an IPv6 address in brackets, with or without a port", () => {
    expect(parseSshTarget("root@[fd7a:115c:a1e0::1]")).toMatchObject({ host: "fd7a:115c:a1e0::1", port: 0 });
    expect(parseSshTarget("root@[fd7a:115c:a1e0::1]:2222")).toMatchObject({
      host: "fd7a:115c:a1e0::1",
      port: 2222,
    });
    expect(parseSshTarget("root@[fd7a:115c:a1e0::1]:0")).toBeNull();
  });

  // Port 0 means "unset" downstream, so a real port has to be in range or the
  // whole input is a typo worth rejecting.
  it("rejects a port that isn't one", () => {
    expect(parseSshTarget("root@h:0")).toBeNull();
    expect(parseSshTarget("root@h:70000")).toBeNull();
  });

  it("rejects blanks, spaces, empty users and paths", () => {
    expect(parseSshTarget("")).toBeNull();
    expect(parseSshTarget("   ")).toBeNull();
    expect(parseSshTarget("root@host extra")).toBeNull();
    expect(parseSshTarget("@host")).toBeNull();
    expect(parseSshTarget("root@host/path")).toBeNull();
  });

  // The command as it stands in someone's shell history.
  it("takes the whole ssh command, with its port, login and key", () => {
    expect(parseSshTarget("ssh root@10.0.0.5")).toMatchObject({ host: "10.0.0.5", user: "root" });
    expect(parseSshTarget("ssh -p 2222 root@10.0.0.5")).toMatchObject({ port: 2222 });
    expect(parseSshTarget("root@10.0.0.5 -p2222")).toMatchObject({ port: 2222 });
    expect(parseSshTarget("-i ~/.ssh/work -l deploy box")).toEqual({
      host: "box",
      user: "deploy",
      port: 0,
      key: "~/.ssh/work",
    });
  });

  it("still takes a server that is called ssh", () => {
    expect(parseSshTarget("ssh")).toMatchObject({ host: "ssh" });
  });

  // Left out, any of these would connect somewhere or some way nobody asked for.
  it("rejects options it can't honor", () => {
    expect(parseSshTarget("ssh -J bastion root@h")).toBeNull();
    expect(parseSshTarget("ssh -p root@h")).toBeNull();
    expect(parseSshTarget("ssh root@h -p")).toBeNull();
    expect(parseSshTarget("ssh root@h uptime")).toBeNull();
    expect(parseSshTarget("ssh://root@h")).toBeNull();
  });

  // A username can contain @ (an email-style login), so the split is on the LAST
  // one — otherwise the host would come out as the tail of the username.
  it("splits on the last @ so email-style logins survive", () => {
    expect(parseSshTarget("me@corp.com@bastion")).toMatchObject({
      user: "me@corp.com",
      host: "bastion",
    });
  });
});

describe("formatSshTarget", () => {
  it("gives back text that reads as the same target", () => {
    for (const text of ["build-box", "deploy@10.0.0.9", "deploy@10.0.0.9 -p 2222 -i ~/.ssh/deploy", "root@fe80::1 -p 22"]) {
      expect(formatSshTarget(parseSshTarget(text)!)).toBe(text);
    }
    expect(formatSshTarget(parseSshTarget("ssh root@box:2200")!)).toBe("root@box -p 2200");
  });
});
