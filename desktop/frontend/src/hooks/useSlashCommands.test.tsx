// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ListAgentCommands } from "../../bridge/commands";
import type { SlashCommand } from "../slashCommands";
import { useSlashCommands } from "./useSlashCommands";

vi.mock("../../bridge/commands", () => ({ ListAgentCommands: vi.fn() }));
vi.mock("../store/lpmCommands", () => ({ recordSlashCommand: vi.fn(), useLpmCommandLists: () => null }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const listed = vi.mocked(ListAgentCommands);
const command = (name: string): SlashCommand => ({ name, description: "", argumentHint: "", source: "project" });

let hook: ReturnType<typeof useSlashCommands>;
function Probe({ cwd }: { cwd: string }) {
  hook = useSlashCommands("claude", cwd, true, null);
  return null;
}
const root = createRoot(document.createElement("div"));
const show = (cwd: string) => act(async () => root.render(createElement(Probe, { cwd })));
const names = () => hook.filter("").map((c) => c.name);

afterEach(() => act(async () => root.render(null)));

describe("useSlashCommands", () => {
  it("lists a command added while the tab is open once refreshed", async () => {
    listed.mockResolvedValue([command("deploy")]);
    await show("/a");
    expect(names()).toEqual(["deploy"]);

    listed.mockResolvedValue([command("deploy"), command("fresh")]);
    await act(() => hook.refresh());
    expect(names()).toEqual(["deploy", "fresh"]);
  });

  it("keeps the list it has when a refresh fails", async () => {
    listed.mockResolvedValue([command("deploy")]);
    await show("/b");
    listed.mockRejectedValue(new Error("offline"));
    await act(() => hook.refresh());
    expect(names()).toEqual(["deploy"]);
  });

  it("shares a read that is still out", async () => {
    let answer: (list: SlashCommand[]) => void = () => {};
    listed.mockClear();
    listed.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await show("/shared");
    const again = hook.refresh();
    await act(async () => answer([command("deploy")]));
    await again;
    expect(listed).toHaveBeenCalledTimes(1);
    expect(names()).toEqual(["deploy"]);
  });

  it("drops a slow answer for a folder it has left", async () => {
    let answer: (list: SlashCommand[]) => void = () => {};
    listed.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await show("/c");
    listed.mockResolvedValue([command("other")]);
    await show("/d");
    await act(async () => answer([command("late")]));
    expect(names()).toEqual(["other"]);
  });
});
