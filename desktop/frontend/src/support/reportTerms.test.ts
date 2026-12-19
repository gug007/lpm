import { describe, expect, it } from "vitest";
import { reportTerms } from "./reportTerms";

describe("reportTerms", () => {
  it("picks the words that name the bug", () => {
    expect(reportTerms("After I stop my project, port 3000 is still taken: EADDRINUSE when I start it again")).toEqual([
      "3000",
      "EADDRINUSE",
      "project",
    ]);
  });

  it("leaves out paths, addresses and the user's project names", () => {
    const terms = reportTerms(
      "Opening /Users/sam/acme-web in shopfront crashes, see sam@example.com or https://x.dev",
      ["shopfront"],
    );
    expect(terms).toEqual(["Opening", "crashes"]);
  });

  it("leaves out a project's label of more than one word", () => {
    expect(reportTerms("Acme Shop crashes on start with EADDRINUSE", ["acme-shop", "Acme Shop"])).toEqual([
      "EADDRINUSE",
      "crashes",
      "start",
    ]);
  });

  it("finds nothing in a report of common words", () => {
    expect(reportTerms("it doesn't work, please help")).toEqual([]);
  });
});
