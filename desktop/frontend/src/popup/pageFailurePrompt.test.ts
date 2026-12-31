import { describe, expect, it } from "vitest";
import { pageFailurePrompt } from "./pageFailurePrompt";

const failure = { source: "./sales.sh", command: true, ended: "exited with 1", said: "Error: no database\n  at x" };

describe("pageFailurePrompt", () => {
  it("gives the command, how it ended and all it said", () => {
    expect(pageFailurePrompt("Sales", failure)).toBe(
      [
        "The page of the `Sales` mini app in this project couldn't load: its command `./sales.sh` exited with 1. It said:",
        "",
        "```",
        "Error: no database",
        "  at x",
        "```",
        "",
        "Find the cause and fix it.",
      ].join("\n"),
    );
  });

  it("says when the command printed no error", () => {
    expect(pageFailurePrompt("Sales", { ...failure, said: "" })).toBe(
      "The page of the `Sales` mini app in this project couldn't load: its command `./sales.sh` exited with 1, without printing an error. Find the cause and fix it.",
    );
  });

  it("names a page's file", () => {
    const gone = { source: "sales.html", command: false, ended: "", said: "Can't find sales.html." };
    expect(pageFailurePrompt("Sales", gone)).toBe(
      "The page of the `Sales` mini app in this project (`sales.html`) couldn't load. Can't find sales.html. Find the cause and fix it.",
    );
  });
});
