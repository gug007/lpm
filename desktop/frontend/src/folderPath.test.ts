import { describe, expect, it } from "vitest";
import { asParent, completion, folderError, joinFolder, matchFolders, sameFolder, splitTyped } from "./folderPath";

const DIRS = ["blog", "Storefront", "storybook", "data-store"];

describe("a typed folder path", () => {
  it("is the folder listed and the start of a name in it", () => {
    expect(splitTyped("/Users/sam/code/sto")).toEqual({ folder: "/Users/sam/code/", name: "sto" });
    expect(splitTyped("~/co")).toEqual({ folder: "~/", name: "co" });
    expect(splitTyped("~")).toEqual({ folder: "~", name: "" });
    expect(splitTyped("sto")).toEqual({ folder: null, name: "sto" });
    expect(splitTyped("/srv/a\\b")).toEqual({ folder: "/srv/", name: "a\\b" });
  });

  it("reads and writes a Windows path its own way", () => {
    expect(splitTyped("C:\\Users\\sam\\co")).toEqual({ folder: "C:\\Users\\sam\\", name: "co" });
    expect(joinFolder("C:\\Users\\sam", "code")).toBe("C:\\Users\\sam\\code");
    expect(asParent("C:\\")).toBe("C:\\");
    expect(sameFolder("c:/users/sam/", "C:\\Users\\sam")).toBe(true);
  });

  it("joins without doubling a separator", () => {
    expect(joinFolder("/", "srv")).toBe("/srv");
    expect(joinFolder("/srv", "web")).toBe("/srv/web");
    expect(sameFolder("/srv/", "/srv")).toBe(true);
    expect(sameFolder("/srv", "/SRV")).toBe(false);
  });
});

describe("matchFolders", () => {
  it("keeps those that start with the name, whatever its case, else those that hold it", () => {
    expect(matchFolders(DIRS, "sto")).toEqual(["Storefront", "storybook"]);
    expect(matchFolders(DIRS, "a-st")).toEqual(["data-store"]);
    expect(matchFolders(DIRS, "")).toEqual(DIRS);
  });

  it("completes the first one that starts with it", () => {
    expect(completion(matchFolders(DIRS, "sto"), "sto")).toBe("refront");
    expect(completion(matchFolders(DIRS, "a-st"), "a-st")).toBe("");
    expect(completion(DIRS, "")).toBe("");
  });
});

it("says why a folder there didn't open", () => {
  expect(folderError("cannot open /nope: No such file or directory (os error 2)", "/nope", "Studio")).toBe(
    "There is no folder /nope on Studio.",
  );
  expect(folderError("cannot open C:\\x: The system cannot find the path specified. (os error 3)", "C:\\x", "PC")).toMatch(/^There is no folder/);
  expect(folderError("not a directory: /etc/hosts", "/etc/hosts", "Studio")).toContain("is a file");
  expect(folderError("peer not connected", "/x", "Studio")).toBe("peer not connected");
});
