import { beforeEach, describe, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({
  agent: undefined as string | undefined,
  shell: true,
  asked: [] as unknown[],
}));
vi.mock("../agentAway", () => ({
  heldFromShell: (target: unknown) => {
    world.asked.push(target);
    return world.shell;
  },
}));
vi.mock("./heldFromPanel", () => ({ heldFromPanel: () => false }));
vi.mock("../store/terminalTargets", () => ({ terminalTarget: () => ({ agent: world.agent }) }));

import { heldFromTab } from "./heldFromAgent";

describe("heldFromTab", () => {
  beforeEach(() => Object.assign(world, { agent: "claude", shell: true, asked: [] }));

  it("holds a prompt back from the shell a quit agent left", () => {
    expect(heldFromTab("shop", "t1")).toBe(true);
    expect(world.asked).toEqual([expect.objectContaining({ agent: "Claude", terminalId: "t1", elsewhere: true })]);
  });

  it("lets it through to a running agent, and to a tab that never ran one", () => {
    world.shell = false;
    expect(heldFromTab("shop", "t1")).toBe(false);
    Object.assign(world, { agent: undefined, shell: true });
    expect(heldFromTab("shop", "t1")).toBe(false);
  });
});
