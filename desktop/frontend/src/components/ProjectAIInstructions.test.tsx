// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const saved = vi.hoisted(() => ({
  texts: {} as Record<string, string>,
  globalCommit: "",
  rules: null as { useGlobal: boolean; files: Record<string, string[]> } | null,
}));

vi.mock("../../bridge/commands", () =>
  new Proxy(
    {
      ReadProjectInstructions: (_project: string, key: string) =>
        Promise.resolve(saved.texts[key] ?? ""),
      ReadCommitInstructions: () => Promise.resolve(saved.globalCommit),
      ReadRepoRules: () => (saved.rules ? Promise.resolve({ ...saved.rules }) : Promise.reject("unknown command")),
      SetUseGlobalInstructions: (_project: string, on: boolean) => {
        saved.rules!.useGlobal = on;
        return Promise.resolve(null);
      },
    },
    {
      has: () => true,
      get: (target: Record<string, unknown>, prop) =>
        prop === "then" ? undefined : (target[prop as string] ?? vi.fn(() => Promise.resolve(""))),
    },
  ),
);

vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { ProjectAIInstructions } from "./ProjectAIInstructions";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  saved.texts = {};
  saved.globalCommit = "";
  saved.rules = { useGlobal: true, files: {} };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function render() {
  await act(async () => {
    root.render(<ProjectAIInstructions projectName="saas-app" back={{ label: "saas-app", onClick: () => {} }} />);
  });
}

const chip = (el: HTMLElement) =>
  [...el.querySelectorAll("span")].some((s) => s.textContent === "Custom");

function row(label: string): HTMLElement {
  const title = [...container.querySelectorAll("p")].find((p) => p.textContent === label);
  return title!.closest(".justify-between") as HTMLElement;
}

describe("ProjectAIInstructions", () => {
  it("marks a customized row and previews its lines", async () => {
    saved.texts.commit = "Conventional commits.\nMention the ticket.";
    await render();

    const commit = row("Commit instructions");
    expect(chip(commit)).toBe(true);
    expect(commit.textContent).toContain("Conventional commits.");
    expect(commit.textContent).toContain("Mention the ticket.");
    expect(commit.querySelector("button")!.textContent).toBe("Edit");
  });

  it("labels rows that use lpm's default, previews it and offers to customize them", async () => {
    saved.texts.commit = "Conventional commits.";
    await render();

    const branch = row("Branch name instructions");
    expect(branch.textContent).toContain("Default");
    expect(branch.textContent).toContain("Use kebab-case");
    expect(chip(branch)).toBe(false);
    expect(branch.querySelector("button")!.textContent).toBe("Customize");
  });

  it("counts the pull request row as custom when only the description is set", async () => {
    saved.texts["pr-description"] = "List the migrations.";
    await render();

    expect(row("PR instructions").textContent).toContain("List the migrations.");
  });

  it("goes by the repo's rules once the global instructions are turned off", async () => {
    saved.globalCommit = "Be terse.";
    saved.rules = { useGlobal: true, files: { commit: ["AGENTS.md", "commitlint.config.js"] } };
    await render();
    expect(row("Commit instructions").textContent).toContain("Be terse.");

    const toggle = container.querySelector('[role="switch"]') as HTMLButtonElement;
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    await act(async () => toggle.click());

    expect(saved.rules.useGlobal).toBe(false);
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    const commit = row("Commit instructions");
    expect(commit.textContent).toContain("Repo rules");
    expect(commit.textContent).toContain("Follows AGENTS.md and commitlint.config.js, then lpm's default.");
  });

  it("has no switch for a connected computer whose lpm doesn't know it", async () => {
    saved.globalCommit = "Be terse.";
    saved.rules = null;
    await render();
    expect(container.querySelector('[role="switch"]')).toBeNull();
    expect(row("Commit instructions").textContent).toContain("Global");
  });
});
