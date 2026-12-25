import { expect, it } from "vitest";
import { matchingProjects } from "./projectOptions";

const OPTIONS = ["saas-app", "Docs site", "docs-api"].map((label) => ({ value: label, label }));

it("finds the projects holding every word typed", () => {
  const found = (query: string) => matchingProjects(OPTIONS, query).map((o) => o.label);
  expect(found(" DOCS ")).toEqual(["Docs site", "docs-api"]);
  expect(found("docs si")).toEqual(["Docs site"]);
  expect(found("nope")).toEqual([]);
  expect(found("")).toHaveLength(3);
});
