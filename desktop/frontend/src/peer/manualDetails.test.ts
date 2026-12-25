import { describe, expect, it } from "vitest";
import { detailsProblem, portNumber, sortDetails } from "./manualDetails";

const details = (address: string, port = "8766", code = "") => ({ address, port, code });

describe("sortDetails", () => {
  it("moves a port typed with the address to its own field", () => {
    expect(sortDetails(details("192.168.1.40:9000"))).toEqual(details("192.168.1.40", "9000"));
    expect(sortDetails(details("  studio.local : 9000 "))).toEqual(details("studio.local", "9000"));
    expect(sortDetails(details("192.168.1.40"))).toEqual(details("192.168.1.40"));
  });

  it("takes the line as the other computer shows it, in either field", () => {
    const want = details("192.168.1.40", "9000", "0D8B-B028");
    for (const line of [
      "0D8B-B028 · 192.168.1.40:9000",
      " 0D8B-B028·192.168.1.40:9000 ",
      "0D8B-B028 192.168.1.40:9000",
      "Or enter manually: 0D8B-B028 · 192.168.1.40:9000",
    ]) {
      expect(sortDetails(details(line))).toEqual(want);
      expect(sortDetails(details("", "8766", line))).toEqual(want);
    }
  });

  it("keeps a code typed on its own, and a host that looks like one", () => {
    expect(sortDetails(details("10.0.0.2", "8766", " 0D8B-B028 "))).toEqual(details("10.0.0.2", "8766", "0D8B-B028"));
    expect(sortDetails(details("mini-main"))).toEqual(details("mini-main"));
  });

  it("reads a port after a bracketed IPv6 address, and none in a bare one", () => {
    expect(sortDetails(details("[::1]:9000"))).toEqual(details("::1", "9000"));
    expect(sortDetails(details("[fe80::1%en0]"))).toEqual(details("fe80::1%en0"));
    for (const bare of ["::1", "fe80::1", "2001:db8::1:8766"]) {
      expect(sortDetails(details(bare))).toEqual(details(bare));
    }
  });

  it("leaves a port that can't be one where it was typed", () => {
    for (const typed of ["10.0.0.2:99999", "10.0.0.2:0", "10.0.0.2:web", "[::1]:99999"]) {
      expect(sortDetails(details(typed))).toEqual(details(typed));
    }
  });
});

describe("detailsProblem", () => {
  it("names the port that can't be one, in either field", () => {
    expect(detailsProblem(details("10.0.0.2:99999"))).toBe(`"99999" isn't a port. Use a number from 1 to 65535.`);
    expect(detailsProblem(details("[::1]:web"))).toContain('"web"');
    expect(detailsProblem(details("10.0.0.2", "abc"))).toContain('"abc"');
  });

  it("is quiet for details that can be tried", () => {
    for (const ok of [details("10.0.0.2"), details("fe80::1"), details("studio.local", "")]) {
      expect(detailsProblem(ok)).toBeNull();
    }
    expect(portNumber(details("a", ""))).toBe(8766);
    expect(portNumber(details("a", "9000"))).toBe(9000);
  });
});
