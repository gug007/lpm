import { describe, expect, it } from "vitest";
import { feedbackTitle, guessFeedbackKind, type FeedbackKind } from "./feedbackDraft";

describe("guessFeedbackKind", () => {
  it("has no guess for blank text", () => {
    expect(guessFeedbackKind("")).toBeNull();
    expect(guessFeedbackKind("   \n ")).toBeNull();
  });

  it.each([
    "The terminal crashes when I paste a long line",
    "Split panes don't work after I rename a tab. Doesn’t open at all",
    "Services won't start after switching branches",
    "Clicked Build and nothing happens",
  ])("reads %j as a bug", (text) => {
    expect(guessFeedbackKind(text)).toBe("bug");
  });

  it.each([
    "It would be nice to pin projects to the top of the sidebar",
    "Add a dark theme for the diff view",
    "Could you support Windows on ARM?",
    "The branch picker takes about 5 seconds to open in our monorepo (2,400 branches). Could it show the branches I used this week first and load the rest after?",
  ])("reads %j as an idea", (text) => {
    expect(guessFeedbackKind(text)).toBe("suggestion");
  });

  it.each([
    "How do I run two agents on the same project at once?",
    "Is there an option to hide the usage bars?",
    "Where are automation logs stored?",
  ])("reads %j as a question", (text) => {
    expect(guessFeedbackKind(text)).toBe("question");
  });

  it.each<[string, FeedbackKind]>([
    // Reports: when something happens.
    ["When I drag a tab onto another pane the terminal goes blank until I resize the window", "bug"],
    ["When the Mac wakes up, every terminal is empty", "bug"],
    ["when you paste two images only the first one is sent", "bug"],
    ["When switching projects the sidebar jumps to the top", "bug"],
    ["Whenever I rename a project its tabs lose their names", "bug"],
    ["When I’m on battery the usage bars disappear", "bug"],
    ["When I click Run nothing happens", "bug"],
    ["When I paste a long line lpm crashes. Can you fix it?", "bug"],
    // Ideas, though they open the same way.
    ["When I duplicate a project, it would be nice to pick the branch", "suggestion"],
    ["When the build ends, could you play a sound?", "suggestion"],
    ["When I close the last tab, add a way to bring it back", "suggestion"],
    // Questions: a question word follows, or the message asks.
    ["When does the weekly recap come out", "question"],
    ["When will Windows on ARM be ready?", "question"],
    ["When's the next release", "question"],
    ["When I quit lpm, do my dev servers keep running?", "question"],
    ["When I quit lpm, how do I keep my agents going", "question"],
    // Other languages read as they did: only their question mark counts.
    ["Wenn ich einen Tab verschiebe, bleibt das Terminal leer", "suggestion"],
    ["Cuando arrastro una pestaña la terminal queda en blanco", "suggestion"],
    ["¿Cuándo sale la versión para Linux?", "question"],
    ["Quand je ferme lpm, mes agents continuent ?", "question"],
    ["タブを動かすとターミナルが空になる", "suggestion"],
  ])("reads %j as a %s", (text, kind) => {
    expect(guessFeedbackKind(text)).toBe(kind);
  });

  it("calls text with no signal an idea", () => {
    expect(guessFeedbackKind("Dark mode looks great")).toBe("suggestion");
  });

  it("lets a bug win a tie with a request to fix it", () => {
    expect(guessFeedbackKind("The app crashes on start. Could you look at it?")).toBe("bug");
  });
});

describe("feedbackTitle", () => {
  it("takes the first sentence without its period", () => {
    expect(feedbackTitle("Pin projects to the top. I switch between twelve.")).toBe(
      "Pin projects to the top",
    );
  });

  it("keeps a question mark", () => {
    expect(feedbackTitle("How do I run two agents? I tried duplicates.")).toBe(
      "How do I run two agents?",
    );
  });

  it("stops at the first line", () => {
    expect(feedbackTitle("  Build runs twice\n\nSteps: click Build twice")).toBe("Build runs twice");
  });

  it("doesn't split a version number", () => {
    expect(feedbackTitle("0.7.32 broke the footer. It was fine before")).toBe("0.7.32 broke the footer");
  });

  it("cuts a long sentence at a word", () => {
    const title = feedbackTitle(
      "When I open the branch picker in a repository with thousands of branches it takes several seconds every single time",
    );
    expect(title).toBe("When I open the branch picker in a repository with thousands of branches it…");
    expect(title.length).toBeLessThanOrEqual(81);
  });
});
