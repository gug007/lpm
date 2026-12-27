import { expect, it } from "vitest";
import { asShellSees, isIn } from "./goToFolder";

it("knows a folder inside a project from one beside it", () => {
  expect(isIn("/Users/you/Projects/shop", "/Users/you/Projects/shop/")).toBe(true);
  expect(isIn("/Users/you/Projects/shop/apps/web", "/Users/you/Projects/shop")).toBe(true);
  expect(isIn("/Users/you/Projects/shop-old", "/Users/you/Projects/shop")).toBe(false);
  expect(isIn("/Users/you", "/Users/you/Projects/shop")).toBe(false);
  expect(isIn("C:\\Users\\me\\Shop\\web", "c:/Users/me/shop")).toBe(true);
});

it("gives a shell in WSL the project's path as the distro has it", () => {
  const ubuntu = "\\\\wsl.localhost\\Ubuntu\\home\\dana\\app";
  expect(asShellSees("C:\\Users\\me\\shop", "C:\\Users\\me")).toBe("C:\\Users\\me\\shop");
  expect(asShellSees("\\\\wsl.localhost\\Ubuntu\\home\\dana\\docs", ubuntu)).toBe("/home/dana/docs");
  expect(asShellSees("\\\\wsl$\\Ubuntu\\srv", ubuntu)).toBe("/srv");
  expect(asShellSees("\\\\?\\UNC\\wsl$\\Ubuntu\\srv\\x", ubuntu)).toBe("/srv/x");
  expect(asShellSees("C:\\Users\\me\\shop", ubuntu)).toBe("/mnt/c/Users/me/shop");
  expect(asShellSees("\\\\wsl.localhost\\Debian\\srv", ubuntu)).toBeNull();
});
