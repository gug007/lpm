import { describe, expect, it } from "vitest";
import { thoughtGist } from "./thoughtGist";

describe("thoughtGist", () => {
  it("takes a thought's first sentence, as words", () => {
    expect(thoughtGist("The `refresh()` call races the **logout**. So I should lock it.")).toBe(
      "The refresh() call races the logout",
    );
    expect(thoughtGist("Check the queue first")).toBe("Check the queue first");
  });

  it("takes the title a summarised thought opens with", () => {
    expect(thoughtGist("**Investigating the token race**\n\nI'm looking at session.ts.")).toBe(
      "Investigating the token race",
    );
  });

  it("cuts a long sentence at a word", () => {
    const gist = thoughtGist(`${"word ".repeat(60)}end.`)!;
    expect(gist.length).toBeLessThanOrEqual(141);
    expect(gist.endsWith("word…")).toBe(true);
  });

  it("has none for a thought with no words", () => {
    expect(thoughtGist(undefined)).toBeUndefined();
    expect(thoughtGist("  \n\n ")).toBeUndefined();
  });
});
