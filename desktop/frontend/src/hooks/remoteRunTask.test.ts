import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "../store/app";
import type { SpawnTask } from "../types";
import { runRemoteTask } from "./remoteRunTask";

const task = { kind: "command", command: "claude", prompt: "Fix it" } as SpawnTask;
const calls: string[] = [];

beforeEach(() => {
  calls.length = 0;
  useAppStore.setState({
    projects: [{ name: "shop" }] as never,
    refreshProjects: vi.fn(async () => void calls.push("refresh")),
    selectProject: vi.fn((name: string) => void calls.push(`select ${name}`)),
    queueSpawnTask: vi.fn((name: string) => void calls.push(`queue ${name}`)),
  });
});

describe("runRemoteTask", () => {
  it("lists a new copy before starting its task", async () => {
    await runRemoteTask({ project: "shop-a", task, select: true });
    expect(calls).toEqual(["refresh", "select shop-a", "queue shop-a"]);
  });

  it("starts at once in a project already listed", async () => {
    await runRemoteTask({ project: "shop", task, request: 7 });
    expect(calls).toEqual(["queue shop"]);
    expect(useAppStore.getState().queueSpawnTask).toHaveBeenCalledWith("shop", { ...task, request: 7 });
  });

  it("does nothing without a task", async () => {
    await runRemoteTask({ project: "shop-a", task: null });
    expect(calls).toEqual([]);
  });
});
