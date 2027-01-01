// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AskingAgent } from "../quitAsking";
import type { LongCommand } from "../quitCommands";
import type { ServicesPlace } from "../quitServices";
import type { BusyAgentPlace } from "../updateBusyAgents";
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: vi.fn() }));

import { QuitBusyAgentsDialog } from "./QuitBusyAgentsDialog";

const on = { cancel: vi.fn(), answer: vi.fn(), quitNow: vi.fn(), whenDone: vi.fn(), stop: vi.fn(), services: vi.fn() };
let root: Root;
let host: HTMLDivElement;

const place = (count: number): BusyAgentPlace => ({ key: "api", name: "api", count, asking: 0 });
const buttons = () => [...document.querySelectorAll<HTMLButtonElement>("[role='dialog'] button")];
const press = (label: string) => act(() => buttons().find((b) => b.textContent === label)!.click());

function ask(
  places: BusyAgentPlace[],
  canKeep: boolean,
  commands: LongCommand[] = [],
  questions: AskingAgent[] = [],
  services: ServicesPlace[] = [],
  stopServices = false,
) {
  act(() =>
    root.render(
      <QuitBusyAgentsDialog
        places={places}
        questions={questions}
        commands={commands}
        canKeep={canKeep}
        services={services}
        stopServices={stopServices}
        onStopServices={on.services}
        onCancel={on.cancel}
        onAnswer={on.answer}
        onQuitNow={on.quitNow}
        onQuitWhenDone={on.whenDone}
        onStopEverything={on.stop}
      />,
    ),
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("QuitBusyAgentsDialog", () => {
  it("says Quit on both ways out where agents can keep running", () => {
    ask([place(3)], true);
    expect(document.querySelector("[role='dialog'] h3")?.textContent).toBe("Quit lpm while 3 agents are working?");
    expect(buttons().map((b) => b.textContent)).toEqual(["Cancel", "Stop all and quit", "Quit, keep them running"]);
    expect(document.activeElement?.textContent).toBe("Cancel");

    press("Quit, keep them running");
    expect(on.quitNow).toHaveBeenCalledTimes(1);
    press("Stop all and quit");
    expect(on.stop).toHaveBeenCalledTimes(1);
  });

  it("speaks of one agent as one", () => {
    ask([place(1)], true);
    expect(document.querySelector("[role='dialog'] h3")?.textContent).toBe("Quit lpm while an agent is working?");
    expect(buttons().at(-1)?.textContent).toBe("Quit, keep it running");
  });

  it("offers to wait where quitting ends them", () => {
    ask([place(2)], false);
    expect(buttons().map((b) => b.textContent)).toEqual(["Cancel", "Stop all and quit", "Quit when done"]);
    press("Stop all and quit");
    expect(on.stop).toHaveBeenCalledTimes(1);
    press("Quit when done");
    expect(on.whenDone).toHaveBeenCalledTimes(1);
  });

  describe("with an agent stopped on a question", () => {
    const codex: BusyAgentPlace = { key: "ml", name: "ml-pipeline", count: 1, asking: 1, agent: "Codex" };
    const question = (over: Partial<AskingAgent> = {}): AskingAgent => ({
      project: "ml",
      place: "ml-pipeline",
      name: "Codex",
      terminalId: "t1",
      since: Date.now() - 4 * 60_000 - 5_000,
      ...over,
    });
    const title = () => document.querySelector("[role='dialog'] h3")?.textContent;
    const text = () => document.querySelector("[role='dialog']")?.textContent;
    const rows = () =>
      [...document.querySelectorAll("[role='dialog'] li")].map((li) => [...li.children].map((c) => c.textContent));

    it("says who waits, promises no work, and goes to the question", () => {
      ask([codex], true, [], [question()]);
      expect(title()).toBe("Quit lpm while Codex waits for you?");
      expect(text()).toContain("does nothing more until you answer, also with lpm closed:");
      expect(text()).not.toContain("working");
      expect(rows()).toEqual([["ml-pipeline", "waiting for 4m", "Answer Codex"]]);
      press("Answer Codex");
      expect(on.answer).toHaveBeenCalledWith(expect.objectContaining({ project: "ml", terminalId: "t1" }));
      expect(on.quitNow).not.toHaveBeenCalled();
    });

    it("counts several, and one it can't name", () => {
      ask([{ ...codex, agent: undefined }], true, [], [question({ name: null })]);
      expect(title()).toBe("Quit lpm while an agent waits for you?");
      expect(rows()[0].at(-1)).toBe("Answer it");
      ask([codex, { ...codex, key: "b", name: "b" }], true, [], [question()]);
      expect(title()).toBe("Quit lpm while 2 agents wait for you?");
    });

    it("still says quitting ends it where it can't be kept", () => {
      ask([codex], false, [], [question()]);
      expect(text()).toContain("It stopped on a question. Quitting now ends it mid-task:");
    });

    it("beside working ones, counts those and offers the answer on its own row", () => {
      ask([place(2), codex], true, [], [question()]);
      expect(title()).toBe("Quit lpm while 2 agents are working?");
      expect(text()).toContain(
        "The ones working can keep going with lpm closed. The one waiting does nothing more until you answer:",
      );
      expect(rows()).toEqual([
        ["api", "2 working"],
        ["ml-pipeline", "waiting for 4m", "Answer Codex"],
      ]);
    });

    it("offers the answer beside running commands too", () => {
      ask([codex], true, [{ id: "c", place: "web", command: "npm test", since: null, told: true }], [question()]);
      expect(rows()[0]).toEqual(["ml-pipeline", "Codex, waiting for you", "Answer Codex"]);
    });
  });

  describe("with commands running", () => {
    const command = (over: Partial<LongCommand> = {}): LongCommand => ({
      id: "saas-app-1",
      place: "saas-app",
      command: "npm run dev",
      since: Date.now() - 38 * 60_000 - 5_000,
      told: true,
      ...over,
    });
    const title = () => document.querySelector("[role='dialog'] h3")?.textContent;
    const rows = () =>
      [...document.querySelectorAll("[role='dialog'] li")].map((li) => [...li.children].map((c) => c.textContent));
    const text = () => document.querySelector("[role='dialog']")?.textContent;

    it("lists them under the agents, with their project and time", () => {
      ask([{ key: "ml", name: "ml-pipeline", count: 1, asking: 1, agent: "Codex" }], false, [
        command(),
        command({ id: "t", place: "Terminals", command: "pg_restore billing.dump", since: Date.now() - 95 * 60_000 }),
      ]);
      expect(title()).toBe("Quit lpm while work is running?");
      expect(text()).toContain("Quitting now stops these:");
      expect(rows()).toEqual([
        ["ml-pipeline", "Codex, waiting for you"],
        ["saas-app", "npm run dev", "38 min"],
        ["Terminals", "pg_restore billing.dump", "1 h 35 min"],
      ]);
    });

    it("counts a place's agents as agents", () => {
      ask([{ key: "a", name: "a", count: 3, asking: 1 }, place(2), { ...place(2), key: "c", asking: 2 }], false, [
        command(),
      ]);
      expect(rows().slice(0, 3).map(([, detail]) => detail)).toEqual([
        "2 agents working, 1 waiting for you",
        "2 agents working",
        "2 agents waiting for you",
      ]);
    });

    it("asks about commands alone", () => {
      ask([], false, [command({ since: null })]);
      expect(title()).toBe("Quit lpm while a command is running?");
      expect(text()).toContain("Quitting now stops this:");
      expect(rows()).toEqual([["saas-app", "npm run dev"]]);
      expect(buttons().at(-1)?.textContent).toBe("Quit when done");
    });

    it("offers to keep them where terminals outlive lpm", () => {
      ask([], true, [command(), command({ id: "2" })]);
      expect(title()).toBe("Quit lpm while 2 commands are running?");
      expect(text()).toContain("They can keep running with lpm closed");
      expect(buttons().at(-1)?.textContent).toBe("Quit, keep them running");
    });
  });

  it("says the services keep running, and offers to stop them", () => {
    const shop = [{ name: "shop", services: ["web", "api"] }];
    const box = () => document.querySelector<HTMLInputElement>("input[type='checkbox']");
    ask([place(1)], false);
    expect(box()).toBeNull();
    ask([place(1)], false, [], [], shop);
    expect(box()!.checked).toBe(false);
    expect(document.body.textContent).toContain("Stop web and api in shop tooThey keep running with lpm closed");
    act(() => box()!.click());
    expect(on.services).toHaveBeenCalledWith(true);
    ask([place(1)], false, [], [], shop, true);
    expect(box()!.checked).toBe(true);
    expect(document.body.textContent).toContain("Otherwise they keep running with lpm closed");
  });
});
