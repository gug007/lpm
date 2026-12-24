import { describe, expect, it } from "vitest";
import { sshFailureReason } from "./sshFailure";

describe("why ssh gave up", () => {
  it.each([
    ["ssh: connect to host box port 22: Connection refused\r\n", "ssh: connect to host box port 22: Connection refused"],
    ["\x1b[31mWARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!\x1b[0m\r\nHost key verification failed.\r\n", "Host key verification failed."],
    ["\x1b]0;box\x07(dev@box) Password: \r\ndev@box: Permission denied (publickey).\r\n", "dev@box: Permission denied (publickey)."],
  ])("is its last line", (output, reason) => {
    expect(sshFailureReason(output)).toBe(reason);
  });

  it("is unknown when it wrote nothing", () => {
    expect(sshFailureReason("\r\n\x1b[0m")).toBeNull();
  });
});
