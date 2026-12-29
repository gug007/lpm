import { expect, it, vi } from "vitest";

const read = vi.hoisted(() => vi.fn());
vi.mock("./jobsConfig", () => ({ readJobPayloadFrom: read }));

import { duplicateDraft } from "./jobDuplicate";
import { buildJobPayload, type JobInfo } from "./jobsFormat";

const job = (over: Partial<JobInfo> = {}): JobInfo => ({ id: "fix-ci", valid: true, enabled: true, source: "project", ...over });
const payload = {
  label: "Fix CI",
  emoji: "🛠️",
  schedule: { on: "ciFailed", branches: ["main"] },
  check: "gh run list",
  verify: "pnpm test",
  onAnswer: "tg-send",
  duplicate: "worktree",
  run: { prompt: "Make the checks pass.", agent: "codex", model: "gpt-6" },
  sendTo: ["lpm", "slack"],
};

it("carries over every setting under a name of its own, turned on", async () => {
  read.mockResolvedValue({ ...payload, enabled: false });
  const draft = await duplicateDraft("web", job(), ["Fix CI"]);
  const { label, ...rest } = buildJobPayload(draft);
  const { label: _was, ...original } = buildJobPayload(await duplicateDraft("web", job(), []));
  expect(label).toBe("Fix CI copy");
  expect(rest).toEqual(original);
  expect(rest).toMatchObject({ emoji: "🛠️", check: "gh run list", verify: "pnpm test", onAnswer: "tg-send" });
  expect(rest).not.toHaveProperty("enabled");
  expect(draft.targets).toEqual(["web"]);
});

it("reads one from the repository, and counts on from the copies there are", async () => {
  read.mockResolvedValue(payload);
  const draft = await duplicateDraft("web", job({ source: "repo" }), ["Fix CI", "Fix CI copy", "Fix CI copy 2"]);
  expect(read).toHaveBeenLastCalledWith("web", "repo", "fix-ci");
  expect(draft.label).toBe("Fix CI copy 3");
});

it("keeps the projects of a shared one", async () => {
  read.mockResolvedValue({ ...payload, projects: ["web", "api"] });
  expect((await duplicateDraft("web", job({ source: "global" }), [])).targets).toEqual(["web", "api"]);
  read.mockResolvedValue(payload);
  expect((await duplicateDraft("web", job({ source: "global" }), [])).everyProject).toBe(true);
});
