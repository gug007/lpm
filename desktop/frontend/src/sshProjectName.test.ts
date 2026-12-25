import { describe, expect, it } from "vitest";
import { nameHint, nameProblem, suggestSshProjectName } from "./sshProjectName";

const from = (dir: string) => suggestSshProjectName({ dir, user: "deploy", host: "staging" });

describe("the name a new SSH project is offered", () => {
  it("is its folder's", () => {
    expect(from("/srv/web")).toEqual({ name: "web", fromFolder: true });
    expect(from("~/My Apps/Shop API/ ").name).toBe("shop-api");
    expect(from("/opt/.config").name).toBe("config");
  });

  it("is the account's when no folder says anything", () => {
    for (const dir of ["", " ", "/", "~", "~/", "..", "/srv/日本"]) {
      expect(from(dir)).toEqual({ name: "deploy-staging", fromFolder: false });
    }
    expect(suggestSshProjectName({ dir: "", user: "", host: "10.0.0.5" }).name).toBe("10.0.0.5");
  });

  it("says where it came from, and when it had to change", () => {
    expect(nameHint(from("/srv/web"), "web")).toBe("Taken from the folder. Change it if you like.");
    expect(nameHint(from("/srv/web"), "web-2")).toBe("“web” is taken, so this is the next free name.");
    expect(nameHint(from(""), "deploy-staging")).toBeNull();
  });

  it("tells a refused name from any other failure", () => {
    expect(nameProblem('project "web" already exists', "web")).toContain("“web” already exists");
    expect(nameProblem('invalid project name: "con"', "con")).toContain("“con”");
    expect(nameProblem("ssh user is required", "web")).toBeNull();
  });
});
