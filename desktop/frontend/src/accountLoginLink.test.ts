import { describe, expect, it } from "vitest";
import { accountLoginLink } from "./accountLoginLink";

const LINK = "https://claude.com/cai/oauth/authorize?code=true&client_id=9d1c&code_challenge=abc&state=xyz";

describe("accountLoginLink", () => {
  it("reads the link out of colored output", () => {
    expect(accountLoginLink(`If the browser didn't open, visit: \x1b[36m${LINK}\x1b[39m\r\n`)).toBe(LINK);
  });

  it("reads the short link a newer claude prints as a hyperlink", () => {
    const short = "https://claude.ai/oauth/authorize?a-1bCd2EFgHiJkL_mN34Op_qRSTuvWxYzabCdEfGhi0JKL";
    const printed = `visit:\r\n\x1b]8;;${short}\x07\x1b[94m${short}\x1b[39m\x1b]8;;\x07\r\nPaste code here`;
    expect(accountLoginLink(printed)).toBe(short);
    expect(accountLoginLink(`${short.slice(0, 60)}\r\n${short.slice(60)}\r\n`)).toBeNull();
  });

  it("waits until the whole link has arrived", () => {
    expect(accountLoginLink(`visit: ${LINK}`)).toBeNull();
    expect(accountLoginLink("nothing yet\r\n")).toBeNull();
  });

  it("leaves out a link a line break cut short", () => {
    expect(accountLoginLink(`${LINK.slice(0, 60)}\r\n${LINK.slice(60)}\r\n`)).toBeNull();
  });

  it("takes the latest, and only from Claude's own sites", () => {
    const later = LINK.replace("xyz", "later");
    expect(accountLoginLink(`${LINK}\r\n${later}\r\n`)).toBe(later);
    expect(accountLoginLink(`${LINK.replace("claude.com", "claude.com.example.net")}\r\n`)).toBeNull();
  });

  it("reads Codex's own link, and the page for its codes", () => {
    const codex =
      "https://auth.openai.com/oauth/authorize?response_type=code&client_id=app_1&code_challenge=abc&state=xyz&originator=codex_cli_rs";
    expect(accountLoginLink(`navigate to this URL to authenticate:\r\n\r\n${codex}\r\n`)).toBe(codex);
    expect(accountLoginLink(`${codex.slice(0, 80)}\r\n${codex.slice(80)}\r\n`)).toBeNull();
    const device = "https://auth.openai.com/codex/device";
    expect(accountLoginLink(`1. Open this link\r\n   \x1b[94m${device}\x1b[0m\r\n`)).toBe(device);
  });
});
