import { expect, it } from "vitest";
import { loadSeed, project } from "../commands/state";
import { seedFor } from ".";

const open = (query: string) => {
  const choice = seedFor(new URLSearchParams(query));
  loadSeed(choice.seed, choice.omit, choice.working);
  return choice;
};

it("opens the sample at rest on its first project", () => {
  expect(open("seed=sample").selected).toBe("saas-app");
  expect(project("saas-app")?.sessions).toEqual([]);
});

it("opens a working project with each of its agents partway through its task", () => {
  expect(open("seed=sample&working=saas-app").selected).toBe("saas-app");
  const sessions = project("saas-app")!.sessions!;
  expect(sessions.map((s) => [s.kind, s.state])).toEqual([
    ["claude", "running"],
    ["codex", "running"],
  ]);
  for (const s of sessions) {
    expect(s.shown).toBeGreaterThan(0);
    expect(s.shown).toBeLessThan(s.task.steps.length);
  }
  expect(project("docs-site")?.sessions?.map((s) => s.state)).toEqual(["done"]);
});
