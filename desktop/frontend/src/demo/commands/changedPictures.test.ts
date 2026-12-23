import { beforeAll, expect, it, vi } from "vitest";
import type { ImageVersion } from "../../components/review/changedImage";
import { SAMPLE } from "../seed/sample";
import { fileCommands } from "./files";
import { gitCommands } from "./git";
import { historyCommands } from "./history";
import { loadSeed, project } from "./state";

vi.mock("../ipc", () => ({ emitEvent: vi.fn() }));

beforeAll(() => loadSeed(SAMPLE));

const version = (args: Record<string, unknown>) => gitCommands.git_image_version({ source: "working", ...args }) as ImageVersion;

it("answers both sides of an uncommitted picture, and of an SVG that also has a text diff", () => {
  const cwd = project("mobile-app")!.root;
  const both = (path: string) => (["old", "new"] as const).map((side) => version({ cwd, file: { path }, side }));
  const [was, is] = both("assets/icon.png");
  expect(was).toMatchObject({ state: "shown", mimeType: "image/png" });
  expect(is).toMatchObject({ state: "shown", mimeType: "image/png" });
  expect(was).not.toEqual(is);
  expect(both("assets/logo.svg")).toEqual([
    expect.objectContaining({ mimeType: "image/svg+xml" }),
    expect.objectContaining({ mimeType: "image/svg+xml" }),
  ]);
  const diffs = gitCommands.git_file_diffs({ cwd, files: [{ path: "assets/icon.png" }, { path: "assets/logo.svg" }], source: "working" });
  expect(diffs).toMatchObject({ "assets/icon.png": { binary: true, original: "" }, "assets/logo.svg": { binary: false } });
  expect(fileCommands.notes_read_file_as_input({ path: `${cwd}/assets/icon.png` })).toMatchObject({ mimeType: "image/png" });
});

it("answers for a pull request and for a commit that added one", () => {
  const cwd = project("saas-app")!.root;
  const snapshot = { path: "src/export/__snapshots__/invoice.png" };
  expect(version({ cwd, file: snapshot, side: "old", source: "base", head: "pull-64" }).state).toBe("shown");

  const { commits } = historyCommands.git_history({ cwd, skip: 0, limit: 10 }) as { commits: { hash: string; subject: string }[] };
  const head = commits.find((c) => c.subject === "Add the plan picker UI")!.hash;
  const added = { path: "public/plan-picker.png" };
  expect(version({ cwd, file: added, side: "old", source: "base", head }).state).toBe("absent");
  expect(version({ cwd, file: added, side: "new", source: "base", head }).state).toBe("shown");
  expect(historyCommands.git_commit_files({ cwd, hash: head })).toContainEqual(expect.objectContaining({ ...added, added: null }));
});
