import { describe, expect, it } from "vitest";
import { codeAt, secondsLeft } from "./totp";

describe("the demo's authenticator codes", () => {
  it("are the ones RFC 6238 lists", async () => {
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    expect(await codeAt(secret, 59)).toBe("287082");
    expect(await codeAt(secret, 1111111109)).toBe("081804");
    expect(await codeAt(secret, 1234567890)).toBe("005924");
  });

  it("change every 30 seconds", () => {
    expect([0, 9.5, 29, 30].map(secondsLeft)).toEqual([30, 21, 1, 30]);
  });
});
