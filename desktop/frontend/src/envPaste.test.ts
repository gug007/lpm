import { describe, expect, it } from "vitest";
import { parseEnvLines, withPastedEnv, type EnvEntry } from "./envPaste";

describe("parseEnvLines", () => {
  it("reads a .env file's lines, without comments, blanks and quotes", () => {
    const text = [
      "# Payments",
      "STRIPE_KEY=sk_test_123",
      "",
      'NAME="Acme Shop"',
      "GREETING='hi there'",
      "export PORT = 3000",
      "EMPTY=",
      "UNSET= # fill this in",
      "NOTE=hello # said on start",
      "COLOR=#ff8800",
      "URL=https://acme.test/?a=1&b=2#top",
    ].join("\r\n");
    expect(parseEnvLines(text)).toEqual([
      ["STRIPE_KEY", "sk_test_123"],
      ["NAME", "Acme Shop"],
      ["GREETING", "hi there"],
      ["PORT", "3000"],
      ["EMPTY", ""],
      ["UNSET", ""],
      ["NOTE", "hello"],
      ["COLOR", "#ff8800"],
      ["URL", "https://acme.test/?a=1&b=2#top"],
    ]);
  });

  it("keeps a quoted value that runs over several lines whole", () => {
    expect(parseEnvLines('KEY="-----BEGIN-----\nabc==\n-----END-----"\nNEXT=1')).toEqual([
      ["KEY", "-----BEGIN-----\nabc==\n-----END-----"],
      ["NEXT", "1"],
    ]);
    expect(parseEnvLines(String.raw`KEY="a\nb \"c\" \d"`)).toEqual([["KEY", 'a\nb "c" \\d']]);
  });

  it("takes the last value of a name written twice", () => {
    expect(parseEnvLines("A=1\nB=2\nA=3")).toEqual([
      ["A", "3"],
      ["B", "2"],
    ]);
  });

  it.each(["API_KEY", "", "https://acme.test/?a=1", "two words", "# A=1"])("finds none in %j", (text) => {
    expect(parseEnvLines(text)).toEqual([]);
  });
});

describe("withPastedEnv", () => {
  const rows: EnvEntry[] = [
    ["A", "1"],
    ["", ""],
    ["C", "3"],
  ];

  it("fills the blank row it was pasted into, and updates names already there", () => {
    expect(withPastedEnv(rows, 1, [["X", "x"], ["C", "9"], ["Y", "y"]])).toEqual([
      ["A", "1"],
      ["X", "x"],
      ["Y", "y"],
      ["C", "9"],
    ]);
  });

  it("adds after a row that has something in it", () => {
    expect(withPastedEnv(rows, 0, [["X", "x"]])).toEqual([["A", "1"], ["X", "x"], ["", ""], ["C", "3"]]);
  });

  it("drops the blank row when every name was there", () => {
    expect(withPastedEnv(rows, 1, [["A", "2"]])).toEqual([["A", "2"], ["C", "3"]]);
  });
});
