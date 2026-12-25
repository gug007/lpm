import { expect, it, vi } from "vitest";

vi.mock("../terminals", () => ({ GLOBAL_TERMINALS_KEY: "__global__" }));

import { readingFrom } from "./readingPlace";

const here = { terminalId: "t-2", projectName: "saas-app" };
const origin = (projectName: string, terminalId = "t-1") => ({ projectName, terminalId, label: "Claude" });

it("names another tab's reply, with its project when that's another one", () => {
  expect(readingFrom(origin("docs-site"), here)).toBe("Claude in docs-site");
  expect(readingFrom(origin("saas-app"), here)).toBe("Claude");
  expect(readingFrom(origin("__global__"), here)).toBe("Claude in Terminals");
});

it("says nothing in the tab it's from, or of a selection", () => {
  expect(readingFrom(origin("saas-app", "t-2"), here)).toBeNull();
  expect(readingFrom(null, here)).toBeNull();
});
