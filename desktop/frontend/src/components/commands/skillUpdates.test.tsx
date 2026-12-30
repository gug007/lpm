// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DndContext } from "@dnd-kit/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CommandScope, OtherSkill, SkillChanges, SkillSource } from "../../lpmCommands";
import { CommandOtherRow } from "./CommandOtherRow";
import { CommandOtherShare } from "./CommandOtherShare";
import { CommandOtherSource } from "./CommandOtherSource";
import type { SkillRowActions } from "./commandsModel";
import { SkillUpdateAllButton } from "./SkillUpdateAllButton";
import { SkillUpdatesContext, type SkillUpdatesView } from "./skillUpdatesContext";

const openUrl = vi.hoisted(() => vi.fn());
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: openUrl, EventsOn: vi.fn() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const skill: OtherSkill = {
  name: "grilling",
  description: "Question a plan",
  preview: "",
  agents: ["claude"],
  path: "/x/.claude/skills/grilling/SKILL.md",
  folder: null,
  shared: false,
  linked: false,
};

const fromClone: SkillSource = { name: "grilling", kind: "git", label: "~/code/skills", updateAvailable: true };

const CHANGES: SkillChanges = {
  installed: "---\nname: grilling\n---\n\nAsk one question.\n",
  latest: "---\nname: grilling\n---\n\nAsk one question at a time.\nThen stop.\n",
  others: ["references/plans.md", "run.sh"],
  url: "https://github.com/acme/skills/tree/main/grilling",
  problem: null,
};

let container: HTMLDivElement;
let root: Root;

const button = (text: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(text)) ?? null;
const shown = (text: string) => document.body.textContent?.includes(text) ?? false;

function view(over: Partial<SkillUpdatesView> = {}): SkillUpdatesView {
  return {
    sourceOf: (name) => (name === "grilling" ? fromClone : undefined),
    isUpdating: () => false,
    behind: ["grilling"],
    update: vi.fn(),
    changesOf: vi.fn(async () => CHANGES),
    share: vi.fn(),
    ...over,
  };
}

function render(node: ReactNode, updates: SkillUpdatesView) {
  act(() =>
    root.render(
      <SkillUpdatesContext.Provider value={updates}>
        <DndContext>{node}</DndContext>
      </SkillUpdatesContext.Provider>,
    ),
  );
}

function row(scope: CommandScope, over: Partial<OtherSkill> = {}, updates = view()) {
  const actions: SkillRowActions = {
    onSelectOther: vi.fn(),
    onConvert: vi.fn(),
    onOpenInAgentSetup: vi.fn(),
    onMoveOther: vi.fn(),
    foldersOf: () => [],
  };
  render(<CommandOtherRow scope={scope} skill={{ ...skill, ...over }} selected={false} actions={actions} />, updates);
}

describe("a global skill's source", () => {
  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("marks a global skill whose source has a newer version", () => {
    row("global");
    expect(shown("Update available")).toBe(true);
  });

  it("says nothing of a project's skill of the same name", () => {
    row("project");
    expect(shown("Update available")).toBe(false);
  });

  it("offers no Convert for a skill behind a link", () => {
    row("global", { linked: true });
    act(() => {
      button("/grilling")!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    });
    expect(button("Convert to lpm skill")).toBeNull();
    expect(button("Open in Agent setup")).not.toBeNull();
  });

  it("names where it came from and updates it from there", () => {
    const updates = view();
    render(<CommandOtherSource name="grilling" />, updates);
    expect(shown("Git clone")).toBe(true);
    expect(shown("~/code/skills")).toBe(true);
    act(() => button("Update")!.click());
    expect(updates.update).toHaveBeenCalledWith(["grilling"]);
  });

  it("shows what an update changes, without updating", async () => {
    const updates = view();
    render(<CommandOtherSource name="grilling" />, updates);
    await act(async () => button("What changed")!.click());
    expect(updates.changesOf).toHaveBeenCalledWith("grilling");
    expect(updates.update).not.toHaveBeenCalled();
    expect(shown("Ask one question.")).toBe(true);
    expect(shown("Then stop.")).toBe(true);
    expect(shown("+2") && shown("−1")).toBe(true);
    expect(shown("2 more files: references/plans.md, run.sh")).toBe(true);
    act(() => button("Open on GitHub")!.click());
    expect(openUrl).toHaveBeenCalledWith(CHANGES.url);
    act(() => button("What changed")!.click());
    expect(shown("Then stop.")).toBe(false);
  });

  it("says when the source can't be reached, and still links to it", async () => {
    const problem = "GitHub couldn't be reached.";
    const changes = { ...CHANGES, latest: null, others: [], url: "https://gitlab.com/acme/skills", problem };
    render(<CommandOtherSource name="grilling" />, view({ changesOf: async () => changes }));
    await act(async () => button("What changed")!.click());
    expect(shown(problem)).toBe(true);
    expect(button("Open on GitLab")).not.toBeNull();
    expect(shown("Its instructions stay the same.")).toBe(false);
  });

  it("can't be updated twice at once", () => {
    render(<CommandOtherSource name="grilling" />, view({ isUpdating: () => true }));
    expect(button("Updating…")?.disabled).toBe(true);
  });

  it("says why its source couldn't be asked", () => {
    const stale = { ...fromClone, updateAvailable: false, problem: "The clone's remote couldn't be reached." };
    render(<CommandOtherSource name="grilling" />, view({ sourceOf: () => stale }));
    expect(button("Update")).toBeNull();
    expect(shown("The clone's remote couldn't be reached.")).toBe(true);
  });

  it("shows nothing for a skill with no source", () => {
    render(<CommandOtherSource name="lint" />, view());
    expect(shown("Source")).toBe(false);
  });
});

describe("sharing and Update all", () => {
  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("shares a skill and stops", () => {
    const updates = view();
    render(<CommandOtherShare skill={skill} />, updates);
    const share = document.querySelector('[role="switch"]') as HTMLButtonElement;
    expect(share.getAttribute("aria-checked")).toBe("false");
    act(() => share.click());
    expect(updates.share).toHaveBeenCalledWith("grilling", true);
    render(<CommandOtherShare skill={{ ...skill, shared: true }} />, updates);
    act(() => (document.querySelector('[role="switch"]') as HTMLButtonElement).click());
    expect(updates.share).toHaveBeenLastCalledWith("grilling", false);
  });

  it("offers no switch when the computer holding the list can't share", () => {
    render(<CommandOtherShare skill={{ ...skill, shared: undefined }} />, view());
    expect(document.querySelector('[role="switch"]')).toBeNull();
  });

  it("updates every skill that has a newer version and isn't updating yet", () => {
    const updates = view({ behind: ["grilling", "use-spark"], isUpdating: (n) => n === "use-spark" });
    render(<SkillUpdateAllButton />, updates);
    act(() => button("Update all")!.click());
    expect(updates.update).toHaveBeenCalledWith(["grilling"]);
  });

  it("isn't there when nothing has a newer version", () => {
    render(<SkillUpdateAllButton />, view({ behind: [] }));
    expect(button("Update all")).toBeNull();
  });
});
