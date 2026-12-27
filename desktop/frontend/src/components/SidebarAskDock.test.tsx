// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog } from "../agentDialog";

const screen = vi.hoisted(() => ({
  dialogs: {} as Record<string, AgentDialog | undefined>,
  answer: vi.fn<(id: string, shown: AgentDialog, option: { key: string }) => Promise<"sent" | "changed">>(),
}));
vi.mock("../agentDialogScreen", () => ({
  useAgentDialog: (id: string | null) => (id && screen.dialogs[id]) || null,
  answerAgentDialog: screen.answer,
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../notifications/toast", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));

import { useAskDockFold } from "../askDockFold";
import type { SidebarAgentRow } from "../sidebarAgents";
import type { SidebarAsk } from "../sidebarAskDock";
import { SidebarAgentEdges } from "./SidebarAgentEdges";

const dialogOf = (question: string): AgentDialog => ({
  question,
  details: [],
  options: [
    { key: "1", label: "Yes", description: "", selected: true, typed: false },
    { key: "2", label: "No", description: "", selected: false, typed: false },
  ],
});

const askOf = (project: string, since: number): SidebarAsk => {
  const agent: SidebarAgentRow = {
    key: "a",
    state: "needs-you",
    title: `${project} task`,
    provider: "Claude Code",
    terminalId: `%${project}`,
    since,
    shared: [],
    holdsError: false,
    keys: ["a"],
  };
  return { id: `${project}\na`, project, label: project, agent };
};

const problemOf = (project: string, since: number): SidebarAsk => {
  const ask = askOf(project, since);
  return { ...ask, agent: { ...ask.agent, state: "error", holdsError: true } };
};

let container: HTMLElement;
let root: Root;
let now: number;
const onOpenAgent = vi.fn();
const tops: Record<string, number> = {};

function List({ asks, problems }: { asks: SidebarAsk[]; problems: SidebarAsk[] }) {
  const ref = useRef<HTMLElement>(null);
  return (
    <div>
      <nav ref={ref}>
        {["api", "web"].map((project) => (
          <div key={project} data-agent-rows={project}>
            <div data-agent-block="a" data-project={project}>
              <button data-agent-row="a" data-edge-agent="needs-you" data-project={project} />
            </div>
          </div>
        ))}
        <button data-edge-agent="working" data-project="busy" />
      </nav>
      <SidebarAgentEdges listRef={ref} asks={asks} problems={problems} onOpenAgent={onOpenAgent} />
    </div>
  );
}

async function nextFrame() {
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
}

/** Scrolls the 100–400 list so each project's rows start where `at` says. */
async function scrollTo(at: Record<string, number>) {
  Object.assign(tops, at);
  container.querySelector("nav")!.dispatchEvent(new Event("scroll"));
  await nextFrame();
}

async function mount(asks: SidebarAsk[], at: Record<string, number>, problems: SidebarAsk[] = []) {
  Object.assign(tops, at);
  act(() => root.render(<List asks={asks} problems={problems} />));
  await nextFrame();
}

const dock = (end: string) => container.querySelector<HTMLElement>(`[data-ask-dock="${end}"]`);
const button = (text: string) =>
  [...container.querySelectorAll<HTMLButtonElement>("[data-ask-dock] button")].find(
    (b) => b.textContent?.includes(text) || b.getAttribute("aria-label")?.includes(text),
  )!;
const click = (text: string) => act(async () => button(text).click());

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const top = this.tagName === "NAV" ? 100 : (tops[this.dataset.project ?? ""] ?? 0);
    const height = this.tagName === "NAV" ? 300 : this.dataset.agentBlock ? 120 : this.dataset.project ? 26 : 0;
    return { top, height, bottom: top + height, width: 260 } as DOMRect;
  });
  now = 10_000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  screen.dialogs = { "%api": dialogOf("Run the migration?"), "%web": dialogOf("Which layout?") };
  screen.answer.mockReset();
  screen.answer.mockResolvedValue("sent");
  onOpenAgent.mockReset();
  useAskDockFold.setState({ folded: false });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("the docked question", () => {
  const api = askOf("api", 1000);
  const web = askOf("web", 2000);

  it("shows at the end its row is past, and lets go once the row is back", async () => {
    await mount([api], { api: 500, web: 200, busy: 200 });
    expect(dock("above")).toBeNull();
    expect(dock("below")?.textContent).toContain("api");
    expect(dock("below")?.textContent).toContain("Run the migration?");

    await scrollTo({ api: 250 });
    expect(dock("below")).toBeNull();

    await scrollTo({ api: 20 });
    expect(dock("above")?.textContent).toContain("Run the migration?");
  });

  it("answers from there, but not with a click it turned up under", async () => {
    await mount([api], { api: 500, web: 200, busy: 200 });
    now += 100;
    await click("Yes");
    expect(screen.answer).not.toHaveBeenCalled();

    now += 1000;
    await click("Yes");
    expect(screen.answer).toHaveBeenCalledWith("%api", screen.dialogs["%api"], screen.dialogs["%api"]!.options[0]);
  });

  it("steps through several, the longest wait first", async () => {
    await mount([api, web], { api: 700, web: 500, busy: 200 });
    expect(dock("below")?.textContent).toContain("Run the migration?");
    expect(dock("below")?.textContent).toContain("1 of 2");
    await click("show the next");
    expect(dock("below")?.textContent).toContain("Which layout?");
    expect(dock("below")?.textContent).toContain("2 of 2");
    await click("show the next");
    expect(dock("below")?.textContent).toContain("Run the migration?");
  });

  it("opens one end, and the other when it is asked for", async () => {
    await mount([api, web], { api: 0, web: 500, busy: 200 });
    expect(dock("above")?.querySelector('[role="group"]')).not.toBeNull();
    expect(dock("below")?.textContent).toContain("needs you");
    expect(dock("below")?.querySelector('[role="group"]')).toBeNull();
    await act(async () => dock("below")!.querySelector("button")!.click());
    expect(dock("below")?.querySelector('[role="group"]')).not.toBeNull();
    expect(dock("above")?.querySelector('[role="group"]')).toBeNull();
  });

  it("folds to one line and stays folded for the next question", async () => {
    await mount([api], { api: 500, web: 500, busy: 200 });
    await click("Fold to one line");
    expect(dock("below")?.textContent).toContain("Run the migration?");
    expect(dock("below")?.querySelector('[role="group"]')).toBeNull();
    act(() => root.render(<List asks={[web]} problems={[]} />));
    await nextFrame();
    expect(dock("below")?.textContent).toContain("Which layout?");
    expect(dock("below")?.querySelector('[role="group"]')).toBeNull();
  });

  it("says who waits when the question can't be read, and opens the agent", async () => {
    screen.dialogs = {};
    await mount([api], { api: 500, web: 200, busy: 200 });
    expect(dock("below")?.textContent).toContain("api task");
    expect(dock("below")?.querySelector('[role="group"]')).toBeNull();
    await click("api task");
    expect(onOpenAgent).toHaveBeenCalledWith("api", api.agent);
  });

  it("goes to the row in the list", async () => {
    const scrolled = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrolled;
    await mount([api], { api: 500, web: 200, busy: 200 });
    await act(async () => dock("below")!.querySelector<HTMLButtonElement>('[title="Show api in the list"]')!.click());
    expect(scrolled.mock.contexts[0]).toBe(container.querySelector('[data-agent-rows="api"] [data-agent-block]'));
  });

  it("scrolls the list with a wheel turned over it", async () => {
    await mount([api], { api: 500, web: 200, busy: 200 });
    const list = container.querySelector("nav")!;
    const wheel = (deltaY: number) =>
      act(() => void button("api task").dispatchEvent(new WheelEvent("wheel", { deltaY, bubbles: true })));
    wheel(40);
    wheel(-15);
    expect(list.scrollTop).toBe(25);
  });

  it("speaks for the waiting agents, leaving the line to the others", async () => {
    await mount([api], { api: 500, web: 200, busy: 600 });
    const runs = [...dock("below")!.querySelectorAll(".sidebar-edge-run")].map((run) => run.className);
    expect(runs).toEqual(["sidebar-edge-run sidebar-edge-working"]);
    expect(container.querySelectorAll(".sidebar-edge")).toHaveLength(1);
  });

  it("keeps the place over a problem past the same end, and counts it", async () => {
    await mount([api], { api: 500, web: 600, busy: 200 }, [problemOf("web", 3000)]);
    expect(dock("below")?.textContent).toContain("Run the migration?");
    expect(dock("below")?.querySelector('[title="1 agent stopped on a problem further down"]')?.textContent).toBe("1");
    await click("Fold to one line");
    expect(dock("below")?.textContent).toContain("+1");
  });
});

describe("a problem out of view", () => {
  const web = problemOf("web", Date.now() - 3 * 60_000 - 5000);

  it("names the agent, where it is and how long ago it stopped", async () => {
    await mount([], { api: 200, web: 500, busy: 200 }, [web]);
    expect(dock("above")).toBeNull();
    expect(dock("below")?.textContent).toBe("web taskproblemin web3m");
    await scrollTo({ web: 250 });
    expect(dock("below")).toBeNull();
  });

  it("opens the agent and scrolls its row into view", async () => {
    const scrolled = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrolled;
    await mount([], { api: 200, web: 0, busy: 200 }, [web]);
    await act(async () => dock("above")!.querySelector("button")!.click());
    expect(onOpenAgent).toHaveBeenCalledWith("web", web.agent);
    expect(scrolled.mock.contexts[0]).toBe(container.querySelector('[data-agent-rows="web"] [data-agent-block]'));
  });

  it("says a used-up plan is a limit, and counts the rest", async () => {
    const limited = { ...web, agent: { ...web.agent, limit: { headline: "Claude hit its 5-hour limit", resetsAt: 0 } } };
    await mount([], { api: 500, web: 600, busy: 200 }, [limited, problemOf("api", Date.now())]);
    expect(dock("below")?.textContent).toBe("web taskin web+1Limit");
  });
});
