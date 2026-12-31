import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { errorCopyText, plainText, splitErrorMessage } from "./toastText";

describe("splitErrorMessage", () => {
  it("leads with the label and keeps a short reason as the description", () => {
    expect(splitErrorMessage("Pull failed: Not possible to fast-forward, aborting.")).toEqual({
      title: "Pull failed",
      description: "Not possible to fast-forward, aborting.",
    });
  });

  it("moves long raw output under details", () => {
    const raw = `fatal: unable to access 'https://github.com/acme/web.git/': ${"x".repeat(200)}`;
    expect(splitErrorMessage(`Couldn't fetch: ${raw}`)).toEqual({ title: "Couldn't fetch", details: raw });
  });

  it("leads with the first line of multi-line output and keeps all of it, unlabelled, as details", () => {
    expect(splitErrorMessage("Couldn't push: rejected\nhint: Updates were rejected")).toEqual({
      title: "Couldn't push",
      description: "rejected",
      details: "rejected\nhint: Updates were rejected",
    });
  });

  it("leaves git's error: and fatal: out of the reason, but not out of what is copied", () => {
    const said = splitErrorMessage("Couldn't delete fix/login: error: cannot delete branch 'fix/login'");
    expect(said.title).toBe("Couldn't delete fix/login");
    expect(said.description).toBe("Cannot delete branch 'fix/login'");
    expect(errorCopyText(said.title, said.reason, said.details)).toBe(
      "Couldn't delete fix/login\nerror: cannot delete branch 'fix/login'",
    );

    const raw = "error: your local changes would be overwritten:\n\tapp.ts\nAborting";
    const long = splitErrorMessage(`Couldn't switch to main: ${raw}`);
    expect(long.description).toBe("Your local changes would be overwritten:");
    expect(errorCopyText(long.title, long.reason, long.details)).toBe(`Couldn't switch to main\n${raw}`);
  });

  it("splits a Couldn't off its reason however long the name in it is", () => {
    const title = `Couldn't delete feature/${"long-".repeat(12)}name`;
    expect(splitErrorMessage(`${title}: fatal: no such branch`)).toMatchObject({ title, description: "No such branch" });
  });

  it("doesn't split on a colon that isn't a label", () => {
    expect(splitErrorMessage("Couldn't open :5432")).toEqual({ title: "Couldn't open :5432" });
    expect(splitErrorMessage("See https://lpm.cx/help")).toEqual({ title: "See https://lpm.cx/help" });
  });

  it("clips an unlabelled long message to its first sentence", () => {
    const text = `The relay refused the share. ${"More words. ".repeat(20)}`;
    expect(splitErrorMessage(text)).toEqual({ title: "The relay refused the share.", details: text.trim() });
  });
});

describe("errorCopyText", () => {
  it("copies a reason that opens the raw output once", () => {
    const { title, description, details } = splitErrorMessage("Couldn't push: To github.com:acme/web.git\n ! [rejected] HEAD -> main");
    expect(errorCopyText(title, description, details)).toBe("Couldn't push\nTo github.com:acme/web.git\n ! [rejected] HEAD -> main");
  });

  it("keeps a reason the output doesn't start with", () => {
    expect(errorCopyText("Committed, but not pushed", "offline", "fatal: offline")).toBe(
      "Committed, but not pushed\noffline\nfatal: offline",
    );
  });
});

describe("plainText", () => {
  it("reads strings, numbers and the text inside elements", () => {
    expect(plainText("a")).toBe("a");
    expect(plainText(3)).toBe("3");
    expect(plainText(createElement("b", null, "bold ", createElement("i", null, "words")))).toBe("bold words");
    expect(plainText(null)).toBe("");
  });
});
