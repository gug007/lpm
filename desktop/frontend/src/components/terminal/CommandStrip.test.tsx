import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CommandStrip } from "./CommandStrip";

const said = (above: { code?: number; ms?: number }) =>
  renderToStaticMarkup(<CommandStrip above={{ command: "go test -v ./...", line: 3, ...above }} onGo={() => {}} />).replace(
    /<[^>]*>/g,
    "|",
  );

describe("CommandStrip", () => {
  it("says the command and how it ended", () => {
    expect(said({ code: 1, ms: 72_000 })).toMatch(/go test -v \.\/\.\.\.\|.*exit 1, 1m 12s/);
    expect(said({ code: 0, ms: 4_200 })).toMatch(/\|4s\|/);
    expect(said({ code: 2 })).toMatch(/\|exit 2\|/);
    expect(said({ code: 0, ms: 40 })).not.toContain("0s");
  });
});
