import { beforeEach, expect, it, vi } from "vitest";
import type { FileParts } from "../../commitParts";
import { SAMPLE } from "../seed/sample";
import { gitCommands } from "./git";
import { loadSeed, project } from "./state";

vi.mock("../ipc", () => ({ emitEvent: vi.fn() }));

beforeEach(() => loadSeed(SAMPLE));

const FILE = "src/lib/billing.ts";
const parts = (cwd: string, path = FILE) => gitCommands.git_file_parts({ cwd, path }) as FileParts | null;

it("offers billing.ts as two changes, and the new file only whole", () => {
  const { root: cwd } = project("saas-app")!;
  expect(parts(cwd)).toMatchObject({ parts: 2, modeChanged: false });
  expect(parts(cwd, "src/lib/stripe-webhook.ts")).toBeNull();
  expect(gitCommands.git_diff({ cwd, files: [FILE] })).toContain("+    trial_period_days: 14,");
});

it("commits the ticked change and leaves the other uncommitted", () => {
  const { root: cwd, git } = project("saas-app")!;
  const { stamp } = parts(cwd)!;
  const ahead = git.ahead;
  const commit = (picked: string) =>
    gitCommands.git_commit_parts({ cwd, message: "m", files: [], parts: [{ path: FILE, stamp: picked, parts: [0] }] });
  expect(() => commit("other")).toThrow();
  commit(stamp);
  const left = parts(cwd)!;
  expect(left.parts).toBe(1);
  expect(left.diff).toContain("+    trial_period_days: 14,");
  expect(left.diff).not.toContain("+  const price");
  expect(git.ahead).toBe(ahead + 1);
});
