import { describe, expect, it } from "vitest";
import { matchingSshHosts, sshHostAddress } from "./sshConfigHosts";

const host = (name: string, hostName = "", user = "", port = 0) => ({ name, hostName, user, port, identityFile: "" });
const HOSTS = [
  host("build-server", "10.0.4.17", "ci"),
  host("devbox", "devbox.local", "you"),
  host("github.com", "", "git"),
  host("nas"),
  host("staging", "staging.example.com", "deploy", 2222),
  host("web-1", "10.0.4.20", "deploy"),
];
const names = (typed: string) => matchingSshHosts(HOSTS, typed).map((h) => h.name);

describe("matchingSshHosts", () => {
  it("offers the first four servers, never a git site", () => {
    expect(names("")).toEqual(["build-server", "devbox", "nas", "staging"]);
    expect(names("git")).toEqual([]);
    expect(matchingSshHosts([host("work", "github.com")], "")).toEqual([]);
  });

  it("narrows by name, login and address", () => {
    expect(names("DEV")).toEqual(["devbox"]);
    expect(names("deploy@")).toEqual(["staging", "web-1"]);
    expect(names("10.0.4")).toEqual(["build-server", "web-1"]);
    expect(names("root@203.0.113.9")).toEqual([]);
  });

  it("has nothing left to offer once one is typed in full", () => {
    expect(names("nas")).toEqual([]);
  });
});

describe("sshHostAddress", () => {
  it("says the login, the address and an unusual port", () => {
    expect(sshHostAddress(HOSTS[0])).toBe("ci@10.0.4.17");
    expect(sshHostAddress(HOSTS[4])).toBe("deploy@staging.example.com, port 2222");
    expect(sshHostAddress(host("box", "", "me", 22))).toBe("me@box");
    expect(sshHostAddress(host("nas"))).toBe("");
  });
});
