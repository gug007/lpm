import { expect, it } from "vitest";
import { hostLineProblem, readHostLine } from "./sshHostLine";

it("takes a command, a login and a port apart", () => {
  const web = { host: "web-1", user: "deploy", port: 2222, key: "" };
  expect(readHostLine("ssh -p 2222 deploy@web-1")).toEqual(web);
  expect(readHostLine(" deploy@web-1:2222\n")).toEqual(web);
  expect(readHostLine("web-1:2222")).toEqual({ ...web, user: "" });
  expect(readHostLine("ssh -i ~/.ssh/key deploy@web-1")).toEqual({ ...web, port: 0, key: "~/.ssh/key" });
  expect(readHostLine("ssh staging")).toMatchObject({ host: "staging", user: "" });
});

it("leaves a host or an alias as typed", () => {
  for (const host of ["web-1", "10.0.0.5", "staging.example.com", "fd7a:115c:a1e0::1", "::1", ""]) {
    expect(readHostLine(host), host).toBeNull();
    expect(hostLineProblem(host), host).toBeNull();
  }
});

it("says what it can't keep instead of cutting it", () => {
  expect(hostLineProblem("ssh -J jump deploy@web-1")).toContain("can't keep -J here");
  expect(hostLineProblem("ssh -oProxyJump=jump web-1")).toContain("can't keep -o here");
  for (const line of ["ssh://deploy@web-1", "ssh web-1 ls", "deploy@web-1:/srv", "ssh -p x web-1"]) {
    expect(hostLineProblem(line), line).toContain("Use user@server");
  }
});
