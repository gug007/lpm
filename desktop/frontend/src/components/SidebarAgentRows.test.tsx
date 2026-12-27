// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const app = vi.hoisted(() => ({
  projects: [],
  removingNames: new Set<string>(),
  openSettingsTab: vi.fn(),
  openMachineSettings: vi.fn(),
  setSettingsTab: vi.fn(),
}));
vi.mock("../store/app", () => ({ useAppStore: (select: (s: typeof app) => unknown) => select(app) }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
const finishPaused = vi.hoisted(() => vi.fn());
vi.mock("../agentArchive", async (actual) => ({ ...(await actual<typeof import("../agentArchive")>()), finishPaused }));

vi.mock("./SidebarAgentAsk", () => ({
  SidebarAgentAsk: ({ terminalId }: { terminalId: string }) => <div data-ask={terminalId} />,
}));

import { SidebarAgentRows } from "./SidebarAgentRows";
import { SidebarAgentSummary } from "./SidebarAgentSummary";
import type { SidebarAgentRow } from "../sidebarAgents";
import { useArchivingAgents } from "../agentArchive";
import { useSettingsStore } from "../store/settings";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

// The shared clock is read where it stood when the module loaded, a beat behind
// `Date.now()` here — the extra seconds keep the reading off the minute's edge.
const agent = (over: Partial<SidebarAgentRow> = {}): SidebarAgentRow => ({
  key: "claude_code_a",
  state: "needs-you",
  title: "Rebalance worker",
  provider: "Claude Code",
  shared: [],
  holdsError: false,
  terminalId: "%1",
  since: Date.now() - (4 * 60 + 5) * 1000,
  ...over,
  keys: [over.key ?? "claude_code_a"],
});

const lines = () => [...container.querySelectorAll<HTMLButtonElement>("[data-agent-row]")];

describe("SidebarAgentRows", () => {
  it("says a finished agent will start again, seen or not, in place of its check", () => {
    act(() => {
      root.render(
        <SidebarAgentRows
          projectName="web"
          agents={[
            agent({ state: "done", until: Date.now(), scheduled: true }),
            agent({ key: "b", terminalId: "%2", state: "done", seenAt: 1, until: Date.now(), scheduled: true }),
            agent({ key: "c", terminalId: "%3", state: "done", until: Date.now() }),
          ]}
          onOpenAgent={() => {}}
        />,
      );
    });
    const [fresh, seen, done] = lines();
    for (const line of [fresh, seen]) {
      expect(line.textContent).toContain("Scheduled4m");
      expect(line.title).toContain("Starts again by itself. Closing the tab ends that");
    }
    expect(done.querySelector("[data-agent-scheduled]")).toBeNull();
    expect(done.title).not.toContain("Starts again");
  });

  it("times a paused agent from when its turn stopped", () => {
    const pause = { since: Date.now() - (2 * 60 + 5) * 1000, shells: ["npm test"], key: "claude_code_a" };
    act(() => {
      root.render(<SidebarAgentRows projectName="web" agents={[agent({ state: "working", pause })]} onOpenAgent={() => {}} />);
    });
    expect(lines()[0].textContent).toContain("1 shell2m");
  });

  it("marks a fork by its number in front of its name", () => {
    act(() => {
      root.render(
        <SidebarAgentRows
          projectName="docs"
          agents={[
            agent({ title: "Regenerate" }),
            agent({ key: "b", terminalId: "%2", title: "Regenerate · fork 2", fork: 2 }),
            agent({ key: "c", terminalId: "%3", title: "Experiment", fork: 1 }),
          ]}
          onOpenAgent={() => {}}
        />,
      );
    });
    const [original, fork, renamed] = lines();
    expect(original.querySelector("[data-fork-number]")).toBeNull();
    expect(fork.querySelector('[aria-label="Fork 2"]')).not.toBeNull();
    expect(fork.textContent).toContain("Regenerate");
    expect(fork.textContent).not.toContain("· fork");
    expect(renamed.querySelector('[aria-label="Fork 1"]')).not.toBeNull();
    expect(renamed.textContent).toContain("Experiment");
  });

  it("runs a working fork's shimmer from its mark through its name", () => {
    act(() => {
      root.render(
        <SidebarAgentRows
          projectName="docs"
          agents={[agent({ state: "working", title: "Regenerate · fork 2", fork: 2 })]}
          onOpenAgent={() => {}}
        />,
      );
    });
    const shimmer = lines()[0].querySelectorAll(".sidebar-shimmer");
    expect(shimmer).toHaveLength(1);
    expect(shimmer[0].querySelector('[aria-label="Fork 2"]')).not.toBeNull();
    expect(shimmer[0].textContent).toBe("2Regenerate");
  });

  it("names each task after its tab and times it", () => {
    act(() => {
      root.render(
        <SidebarAgentRows
          projectName="crypto-portfolio"
          agents={[
            agent(),
            agent({ key: "codex_1", state: "working", title: "Codex", provider: "Codex" }),
            agent({
              key: "claude_code_b",
              state: "done",
              title: "Ship the picker",
              since: 1_000,
              until: 1_000 + 90_000,
            }),
            agent({ key: "codex_2", state: "idle", title: "Scratch", since: null }),
          ]}
          onOpenAgent={vi.fn()}
        />,
      );
    });

    const rows = lines();
    expect(rows[0].textContent).toBe("Rebalance worker4m");
    expect(rows[1].textContent).toBe("Codex4m");
    // A finished turn reads as how long it took, held still.
    expect(rows[2].textContent).toBe("Ship the picker1m");
    // Idle has no clock worth reading — it is not doing anything.
    expect(rows[3].textContent).toBe("Scratch");
    // The state the mark stands for stays one hover away.
    expect(rows[0].title).toBe("Needs you — Claude Code in crypto-portfolio");
    // A mark for the state that wants the user, a check for the one that
    // landed; work in progress and idle read as color on the name alone.
    expect(rows[0].querySelector("svg")).not.toBeNull();
    expect(rows[1].querySelector("svg")).toBeNull();
    expect(rows[2].querySelector("svg")).not.toBeNull();
    expect(rows[3].querySelector("svg")).toBeNull();
  });

  it("shows a paused task still, with the shells it waits on and for how long", () => {
    // Three minutes and a few seconds into the turn, clear of the minute's edge.
    const stopped = Date.now() - 50_000;
    act(() => {
      root.render(
        <SidebarAgentRows
          projectName="storefront"
          agents={[
            agent({
              key: "claude_code_p",
              state: "working",
              title: "Permissions",
              pause: { since: stopped, shells: ["Wait for Screen Recording permission"], key: "claude_code_a" },
            }),
            agent({
              key: "claude_code_t",
              state: "working",
              title: "Run tests",
              pause: { since: stopped, shells: ["Run unit tests", "Run the linter"], key: "claude_code_a" },
            }),
            agent({ key: "codex_1", state: "working", title: "Fix login", provider: "Codex" }),
          ]}
          onOpenAgent={vi.fn()}
        />,
      );
    });

    const rows = lines();
    expect(rows[0].textContent).toMatch(/^Permissions1 shell5\ds$/);
    expect(rows[1].textContent).toMatch(/^Run tests2 shells5\ds$/);
    expect(rows[2].textContent).toBe("Fix login4m");
    expect(rows[0].querySelector(".sidebar-shimmer")).toBeNull();
    expect(rows[0].querySelector("[data-agent-shells]")).not.toBeNull();
    expect(rows[2].querySelector(".sidebar-shimmer")).not.toBeNull();
    expect(rows[2].querySelector("[data-agent-shells]")).toBeNull();
    expect(rows[0].title).toBe(
      [
        "Paused after 3m — Claude Code in storefront",
        "In the background: Wait for Screen Recording permission",
        "Claude Code carries on when it ends.",
      ].join("\n"),
    );
    expect(rows[1].title).toContain("In the background: Run unit tests · Run the linter");
    expect(rows[1].title).toContain("carries on when one of them ends.");
  });

  it("lights the end of the list only for agents still in play", () => {
    act(() => {
      root.render(
        <SidebarAgentRows
          projectName="crypto-portfolio"
          signalsEdge
          agents={[
            agent({ key: "a", state: "working" }),
            agent({ key: "b", state: "needs-you" }),
            agent({ key: "c", state: "error" }),
            agent({ key: "d", state: "done" }),
            agent({ key: "e", state: "idle" }),
            agent({ key: "f", state: "error", seenAt: 1 }),
          ]}
          onOpenAgent={vi.fn()}
        />,
      );
    });

    expect(lines().map((row) => row.dataset.edgeAgent)).toEqual([
      "working",
      "needs-you",
      "error",
      undefined,
      undefined,
      // Already looked at, however it ended: it waits on nobody.
      undefined,
    ]);
  });

  it("speaks for every agent sharing a tab", () => {
    act(() => {
      root.render(
        <SidebarAgentRows
          projectName="crypto-portfolio"
          signalsEdge
          agents={[agent({ key: "a", state: "needs-you", shared: ["working", "done"] })]}
          onOpenAgent={vi.fn()}
        />,
      );
    });
    expect(lines()[0].dataset.edgeAgent).toBe("needs-you working");
  });

  it("leaves the end of the list alone where nothing can scroll away", () => {
    act(() => {
      root.render(<SidebarAgentRows projectName="crypto-portfolio" agents={[agent()]} onOpenAgent={vi.fn()} />);
    });
    expect(lines()[0].dataset.edgeAgent).toBeUndefined();
  });

  it("marks only the row whose terminal is on screen", () => {
    const rowsFor = (activeTerminalId: string | null) => {
      act(() => {
        root.render(
          <SidebarAgentRows
            projectName="crypto-portfolio"
            agents={[
              agent({ key: "a", terminalId: "%1" }),
              agent({ key: "b", terminalId: "%2" }),
              // A status whose pane the backend never named can't be the tab on
              // screen, however the id compares.
              agent({ key: "c", terminalId: null }),
            ]}
            activeTerminalId={activeTerminalId}
            onOpenAgent={vi.fn()}
          />,
        );
      });
      return lines().map((b) => b.className.includes("bg-[var(--text-primary)]/8"));
    };

    expect(rowsFor("%2")).toEqual([false, true, false]);
    // Nothing is marked for a project that isn't the one being looked at.
    expect(rowsFor(null)).toEqual([false, false, false]);
  });

  it("opens the terminal the clicked agent is in", () => {
    const onOpenAgent = vi.fn();
    act(() => {
      root.render(
        <SidebarAgentRows
          projectName="crypto-portfolio"
          agents={[agent()]}
          onOpenAgent={onOpenAgent}
        />,
      );
    });

    act(() => {
      container.querySelector("button")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onOpenAgent).toHaveBeenCalledWith(
      "crypto-portfolio",
      expect.objectContaining({ terminalId: "%1" }),
    );
  });
});

describe("SidebarAgentRows menu", () => {
  const onAgentAction = vi.fn();
  const openMenu = (over: Partial<SidebarAgentRow> = {}, actions = true) => {
    act(() => {
      root.render(
        <SidebarAgentRows
          projectName="crypto-portfolio"
          agents={[agent(over)]}
          onOpenAgent={vi.fn()}
          onAgentAction={actions ? onAgentAction : undefined}
        />,
      );
    });
    act(() => {
      container.querySelector("button")?.dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, clientX: 40, clientY: 80 }),
      );
    });
    return [...document.querySelectorAll(".menu-pop button")].map((b) => b.textContent);
  };

  it("offers the tab's actions and hands them back with the row", () => {
    expect(openMenu()).toEqual([
      "Open",
      "Rename",
      "Copy last answer",
      "Fork session",
      "Share tab…",
      "Move to",
      expect.stringContaining("Answer it first"),
      "Agent settings…",
      "Close tab",
    ]);
    expect(document.querySelector(".menu-pop")?.textContent).toContain("Claude Code · Needs you");
    act(() => {
      [...document.querySelectorAll<HTMLButtonElement>(".menu-pop button")]
        .find((b) => b.textContent === "Close tab")
        ?.click();
    });
    expect(onAgentAction).toHaveBeenCalledWith(
      "crypto-portfolio",
      expect.objectContaining({ terminalId: "%1" }),
      "close",
      { x: 40, y: 80 },
    );
    expect(document.querySelector(".menu-pop")).toBeNull();
  });

  it("only opens a row that has no tab yet, or no one to act on it", () => {
    const archiveLater = expect.stringContaining("Answer it first");
    expect(openMenu({ terminalId: null })).toEqual(["Open", archiveLater, "Agent settings…"]);
    act(() => document.querySelector<HTMLButtonElement>(".menu-pop button")?.click());
    expect(openMenu({}, false)).toEqual(["Open", archiveLater, "Agent settings…"]);
  });

  it("stops a working agent, and only one whose turn is running", () => {
    expect(openMenu({ state: "working" }).slice(0, 3)).toEqual(["Open", "Rename", "Stop"]);
    act(() => {
      [...document.querySelectorAll<HTMLButtonElement>(".menu-pop button")].find((b) => b.textContent === "Stop")?.click();
    });
    expect(onAgentAction).toHaveBeenCalledWith("crypto-portfolio", expect.anything(), "stop", { x: 40, y: 80 });
    const pause = { since: 1, shells: ["Run the test suite"], key: "claude_code_a" };
    expect(openMenu({ state: "working", pause })).not.toContain("Stop");
    expect(openMenu()).not.toContain("Stop");
    expect(openMenu({ state: "done" })).not.toContain("Stop");
  });

  it("keeps Archive out of reach until the turn ends", () => {
    openMenu({ state: "working" });
    const archive = [...document.querySelectorAll<HTMLButtonElement>(".menu-pop button")].find((b) =>
      b.textContent?.startsWith("Archive"),
    );
    expect(archive?.disabled).toBe(true);
    expect(archive?.textContent).toContain("Available once the turn ends");
  });

  it("lets a seen finish go back to unread, or be archived", () => {
    const labels = openMenu({ state: "done", seenAt: 1 });
    expect(labels).toContain("Mark as unread");
    expect(labels.find((l) => l?.startsWith("Archive"))).not.toContain("Answer it first");
    expect(document.querySelector(".menu-pop")?.textContent).toContain("Done · Seen");
  });

  it("marks a paused agent finished from its row, and offers it only while paused", () => {
    const pause = { since: 1, shells: ["Run the test suite"], key: "claude_code_a" };
    const labels = openMenu({ state: "working", pause });
    expect(labels.slice(0, 3)).toEqual(["Open", "Rename", "Mark as finished"]);
    act(() => {
      [...document.querySelectorAll<HTMLButtonElement>(".menu-pop button")]
        .find((b) => b.textContent === "Mark as finished")
        ?.click();
    });
    expect(finishPaused).toHaveBeenCalledWith("crypto-portfolio", pause);
    expect(openMenu({ state: "working" })).not.toContain("Mark as finished");
  });

  it("offers to mark a new finish seen only while finished agents are kept", () => {
    expect(openMenu({ state: "error" })).toContain("Mark as seen");
    act(() => document.querySelector<HTMLButtonElement>(".menu-pop button")?.click());
    useSettingsStore.setState({ keepFinishedAgents: false });
    try {
      expect(openMenu({ state: "error" })).not.toContain("Mark as seen");
    } finally {
      useSettingsStore.setState({ keepFinishedAgents: undefined });
    }
  });
});

describe("SidebarAgentSummary", () => {
  it("names the state it is given", () => {
    act(() => root.render(<SidebarAgentSummary agent={agent({ state: "error" })} />));
    expect(container.textContent).toBe("Problem");
  });

  // Which agent gets to speak on the project row is `sidebarProjectAlert`'s
  // call, and is covered there.
});

describe("SidebarAgentRows answers", () => {
  const asks = () => [...container.querySelectorAll<HTMLElement>("[data-ask]")].map((el) => el.dataset.ask);

  it("offers to answer a waiting agent whose terminal isn't on screen", () => {
    act(() => {
      root.render(
        <SidebarAgentRows
          projectName="api"
          agents={[
            agent({ key: "a", terminalId: "%1" }),
            agent({ key: "b", terminalId: "%2", state: "working" }),
            agent({ key: "c", terminalId: "%3" }),
            agent({ key: "d", terminalId: null }),
          ]}
          activeTerminalId="%3"
          onOpenAgent={vi.fn()}
        />,
      );
    });
    expect(asks()).toEqual(["%1"]);
  });

  it("leaves a paired machine's agents to be answered there", () => {
    act(() => {
      root.render(
        <SidebarAgentRows
          projectName="peer-0a1b2c3d-api"
          agents={[agent({ key: "a", terminalId: "%1" })]}
          onOpenAgent={vi.fn()}
        />,
      );
    });
    expect(asks()).toEqual([]);
  });
});

describe("SidebarAgentRows seen agents", () => {
  const render = (agents: SidebarAgentRow[]) =>
    act(() => {
      root.render(<SidebarAgentRows projectName="crypto-portfolio" agents={agents} onOpenAgent={vi.fn()} />);
    });

  it("folds the older seen agents past the number Settings shows", () => {
    render([
      agent({ key: "a", state: "done", seenAt: 1 }),
      agent({ key: "b", state: "done", seenAt: 2 }),
      agent({ key: "c", state: "done", seenAt: 3 }),
      agent({ key: "d", state: "done", seenAt: 4 }),
      agent({ key: "e", state: "done", seenAt: 5 }),
      agent({ key: "f", state: "done", seenAt: 6 }),
      agent({ key: "g", state: "done" }),
    ]);
    expect(lines().map((b) => b.dataset.agentRow)).toEqual(["b", "c", "d", "e", "f", "g"]);
    expect(container.textContent).toContain("1 more seen");
  });

  it("archives a finished row from the keyboard", () => {
    render([agent({ key: "claude_code_z", state: "done", seenAt: 1 })]);
    act(() => {
      lines()[0].dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
    });
    expect(useArchivingAgents.getState().hidden["crypto-portfolio"]).toEqual(["claude_code_z"]);
  });

  it("offers Archive on hover only where the turn has ended", () => {
    render([agent({ key: "w", state: "working" }), agent({ key: "d", state: "done" })]);
    const [working, done] = [...container.querySelectorAll<HTMLButtonElement>("[aria-label^='Archive']")];
    // The button keeps its place on a running row, and says why it waits.
    expect(working.getAttribute("aria-disabled")).toBe("true");
    expect(working.title).toBe("Available once the turn ends");
    const before = useArchivingAgents.getState().hidden["crypto-portfolio"];
    act(() => working.click());
    expect(useArchivingAgents.getState().hidden["crypto-portfolio"]).toEqual(before);
    expect(done.getAttribute("aria-disabled")).toBeNull();
  });
});

describe("SidebarAgentRows agent settings", () => {
  // The panel loads on first open; awaiting a press lets it arrive. Loading it
  // here first keeps a slow cold import (busy CI runners) out of that wait.
  beforeAll(async () => {
    await import("./SidebarAgentSettings");
  });
  const press = async (button: HTMLElement | null | undefined) => {
    await act(async () => button?.click());
    await vi.waitFor(() => expect(panel()).not.toBeNull());
  };
  const update = vi.fn(async () => {});
  const original = useSettingsStore.getState().update;
  const panel = () => document.querySelector<HTMLElement>("[role='dialog'][aria-label^='Agent settings']");
  const settingsButton = (title: string) =>
    container.querySelector<HTMLButtonElement>(`[aria-label='Agent settings for ${title}']`)!;

  beforeEach(() => {
    update.mockClear();
    useSettingsStore.setState({ update, keepFinishedAgents: undefined, autoArchiveAgentsAfter: undefined });
  });
  afterEach(() => {
    useSettingsStore.setState({ update: original, keepFinishedAgents: undefined, autoArchiveAgentsAfter: undefined });
  });

  const render = (agents: SidebarAgentRow[]) =>
    act(() => {
      root.render(<SidebarAgentRows projectName="crypto-portfolio" agents={agents} onOpenAgent={vi.fn()} />);
    });

  it("opens the sidebar's agent settings beside a row, and closes them again", async () => {
    const seenAt = Date.now() - (12 * 60 + 5) * 1000;
    render([agent({ key: "s", state: "done", title: "Ship the picker", seenAt })]);
    const button = settingsButton("Ship the picker");
    expect(panel()).toBeNull();

    await press(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const text = panel()?.textContent ?? "";
    expect(text).toContain("Keep finished agents until archived");
    expect(text).toContain("Archive seen agents after");
    expect(text).toContain("Seen agents per project");
    expect(panel()?.querySelector("[data-agent-settings-line]")?.textContent).toBe("Seen 12m ago · Archived in 48m");

    act(() => button.click());
    expect(panel()).toBeNull();
  });

  it("changes the settings in place, hiding what only applies while finished agents are kept", async () => {
    render([agent({ key: "d", state: "done", title: "Ship the picker" })]);
    await press(settingsButton("Ship the picker"));
    expect(panel()?.querySelector("[data-agent-settings-line]")?.textContent).toBe(
      "Done · Not opened yet · Once opened, it's archived 1 hour later",
    );

    act(() => panel()!.querySelector<HTMLButtonElement>("[role='switch']")!.click());
    expect(update).toHaveBeenCalledWith({ keepFinishedAgents: false });

    act(() => useSettingsStore.setState({ keepFinishedAgents: false }));
    expect(panel()?.textContent).not.toContain("Archive seen agents after");
    expect(panel()?.querySelector("[data-agent-settings-line]")?.textContent).toBe(
      "Done · Not opened yet · Opening it removes the row",
    );
  });

  it("steps the seen agents shown within Settings' range", async () => {
    render([agent({ key: "d", state: "done", title: "Ship the picker" })]);
    await press(settingsButton("Ship the picker"));
    act(() => panel()!.querySelector<HTMLButtonElement>("[aria-label='Increase seen agents per project']")!.click());
    expect(update).toHaveBeenCalledWith({ seenAgentsShown: 6 });
  });

  it("leads on to every agent setting", async () => {
    render([agent({ key: "d", state: "done", title: "Ship the picker" })]);
    await press(settingsButton("Ship the picker"));
    const all = [...panel()!.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent === "All agent settings…",
    );
    act(() => all!.click());
    expect(app.openSettingsTab).toHaveBeenCalledWith("agents");
    expect(panel()).toBeNull();
  });

  it("opens from the row's menu too", async () => {
    render([agent({ key: "w", state: "working", title: "Rebalance worker" })]);
    act(() => {
      lines()[0].dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 10, clientY: 10 }));
    });
    const item = [...document.querySelectorAll<HTMLButtonElement>(".menu-pop button")].find(
      (b) => b.textContent === "Agent settings…",
    );
    await press(item);
    expect(panel()?.querySelector("[data-agent-settings-line]")?.textContent).toBe(
      "Working · Archive waits until the turn ends",
    );
  });
});
