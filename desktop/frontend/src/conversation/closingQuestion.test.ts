import { describe, expect, it } from "vitest";
import { closingQuestion, shortQuestion } from "./closingQuestion";

describe("closingQuestion", () => {
  it("offers the two ways a question names", () => {
    expect(closingQuestion("Tests pass.\n\nShould I push it now, or wait for review?")).toEqual({
      question: "Should I push it now, or wait for review?",
      options: ["Push it now", "Wait for review"],
    });
    expect(closingQuestion("Want me to keep the cache or drop it?")?.options).toEqual(["Keep the cache", "Drop it"]);
  });

  it("offers yes and no to a question that takes them", () => {
    expect(closingQuestion("Done. Should I open a PR?")).toEqual({ question: "Should I open a PR?", options: ["Yes", "No"] });
    expect(closingQuestion("Want me to run the **full** suite?")?.options).toEqual(["Yes", "No"]);
    expect(closingQuestion("Should I push it or not?")?.options).toEqual(["Yes", "No"]);
  });

  it("takes a question that opens with a verb as an offer", () => {
    for (const question of [
      "Refit and score it so you see the honest ones before this is committed?",
      "Push it?",
      "Now run the full suite?",
      "Also re-run the migration?",
      "Push it or not?",
    ]) {
      expect(closingQuestion(`Done. ${question}`)).toEqual({ question, options: ["Yes", "No"] });
    }
    expect(closingQuestion("Keep the cache or drop it?")?.options).toEqual(["Keep the cache", "Drop it"]);
    expect(closingQuestion("So, merge it now, or wait for review?")?.options).toEqual(["Merge it now", "Wait for review"]);
  });

  it("asks for words when a verb asks for something, or for which one", () => {
    for (const question of [
      "Send me the log?",
      "Pick one of these?",
      "Use which port?",
      "Run it when the build is done?",
      "Any objections?",
      "Additional context?",
      "Release notes?",
      "Use Postgres, SQLite or keep the files?",
    ]) {
      expect(closingQuestion(question)).toEqual({ question, options: [] });
    }
  });

  it("names the second way without asking it again", () => {
    expect(closingQuestion("Want me to fix it now, or should I leave it?")?.options).toEqual(["Fix it now", "Leave it"]);
    expect(closingQuestion("Should I push now or do it later?")?.options).toEqual(["Push now", "Do it later"]);
    expect(closingQuestion("Should I fix it, or is it fine as it is?")?.options).toEqual([]);
    expect(closingQuestion("Want me to fix it, or what do you prefer?")?.options).toEqual([]);
  });

  it("reads a question in bold, and one with an example in it", () => {
    expect(closingQuestion("Done.\n\n**Want me to commit this?**")).toEqual({
      question: "Want me to commit this?",
      options: ["Yes", "No"],
    });
    expect(closingQuestion("Should I add a rate limit (e.g. 100 req/min) or caching?")).toEqual({
      question: "Should I add a rate limit (e.g. 100 req/min) or caching?",
      options: ["Add a rate limit (e.g. 100 req/min)", "Caching"],
    });
    expect(closingQuestion("Should I keep it (the cache or the index)?")?.options).toEqual([]);
  });

  it("asks for words when it asks the reader to say or send something", () => {
    for (const question of ["Can you tell me the port number?", "Could you please paste the log?", "Would you share the file?"]) {
      expect(closingQuestion(question)).toEqual({ question, options: [] });
    }
    expect(closingQuestion("Can you run the build?")?.options).toEqual(["Yes", "No"]);
  });

  it("asks for words when the answer can't be picked", () => {
    expect(closingQuestion("Which port should the server use?")).toEqual({
      question: "Which port should the server use?",
      options: [],
    });
    expect(closingQuestion("Is this for iOS or Android?")?.options).toEqual([]);
    expect(closingQuestion("Should I use Postgres, SQLite or keep the files?")?.options).toEqual([]);
    expect(closingQuestion("Should I rewrite the whole parser from scratch using the new grammar, or patch it?")?.options).toEqual([]);
  });

  it("leaves a list of next steps to its own chips", () => {
    const text = "Next steps:\n\n- Add tests\n- Update docs\n\nWant me to do any of these?";
    expect(closingQuestion(text)).toEqual({ question: "Want me to do any of these?", options: [] });
  });

  it("is null for a reply that doesn't end on a question", () => {
    expect(closingQuestion("All done.")).toBeNull();
    expect(closingQuestion("Did it work?\n\nYes, it did.")).toBeNull();
    expect(closingQuestion("- What about `x`?")).toBeNull();
    expect(closingQuestion("```\nwhy?\n```")).toBeNull();
    expect(closingQuestion("")).toBeNull();
  });

  it("reads code and links as their words", () => {
    expect(closingQuestion("Should I rename `user_id`?")?.question).toBe("Should I rename user_id?");
    expect(closingQuestion("Should I follow [the guide](https://x.dev)?")?.question).toBe("Should I follow the guide?");
  });
});

describe("shortQuestion", () => {
  it("leaves out that the agent is asking", () => {
    expect(shortQuestion("Want me to wire it into the sidebar nav?")).toBe("Wire it into the sidebar nav?");
    expect(shortQuestion("So, should I push it now, or wait for review?")).toBe("Push it now, or wait for review?");
    expect(shortQuestion("Would you like me to open a PR?")).toBe("Open a PR?");
  });

  it("keeps a question that isn't an offer as it is", () => {
    for (const question of ["Which port should the server use?", "Do you want it?", "Should I?", "Is this for iOS?"]) {
      expect(shortQuestion(question)).toBe(question);
    }
  });
});
