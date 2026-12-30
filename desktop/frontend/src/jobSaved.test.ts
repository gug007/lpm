import { beforeEach, expect, it, vi } from "vitest";

const { runNow, setEnabled, success, open, app, mirror } = vi.hoisted(() => ({
  runNow: vi.fn(async () => {}),
  setEnabled: vi.fn(async () => {}),
  success: vi.fn(),
  open: vi.fn(),
  app: { setView: vi.fn(), openProjectDetailView: vi.fn() },
  mirror: { project: null as string | null },
}));
vi.mock("../bridge/commands", () => ({ RunJobNow: runNow, SetJobEnabled: setEnabled }));
vi.mock("./notifications/toast", () => ({ toast: { success, error: vi.fn() } }));
vi.mock("./store/automationOpen", () => ({ useAutomationOpen: { getState: () => ({ open }) } }));
vi.mock("./store/app", () => ({ useAppStore: { getState: () => app } }));
vi.mock("./mirror", () => ({
  get MIRROR_PROJECT() {
    return mirror.project;
  },
}));
vi.mock("./jobsConfig", () => ({}));

import { afterJobSaved } from "./jobSaved";
import { defaultJobDraft, type JobDraft, type JobInfo } from "./jobsFormat";
import type { ToastAction, ToastOptions } from "./notifications/types";

const draft = (over: Partial<JobDraft> = {}): JobDraft => ({ ...defaultJobDraft(), label: "Refresh data", ...over });
const everywhere = ["web", "api"];
const off = { id: "j", valid: true, enabled: false } as JobInfo;

const created = async (over: Partial<JobDraft>, where: { tab?: string; host?: string } = {}) => {
  await afterJobSaved({ id: "refresh", draft: draft(over), turnOn: false, everywhere, ...where });
  const [title, card] = success.mock.calls[0] as [string, ToastOptions];
  const press = (label: string) => (card.actions as ToastAction[]).find((a) => a.label === label)!.onClick();
  return { title, card, press, labels: card.actions!.map((a) => a.label) };
};

beforeEach(() => {
  vi.clearAllMocks();
  mirror.project = null;
});

it("names a new automation, says when it first runs, and runs or opens it", async () => {
  const { title, card, press, labels } = await created({ targets: ["web"], scheduleKind: "event", eventOn: "ciFailed" });
  expect(title).toBe("Refresh data");
  expect(card.description).toBe("Created. Runs when CI fails.");
  expect(labels).toEqual(["Run now", "Open"]);
  press("Run now");
  expect(runNow).toHaveBeenCalledWith("web", "refresh");
  press("Open");
  expect(open).toHaveBeenCalledWith({ id: "refresh", project: "web", host: null });
  expect(app.setView).toHaveBeenCalledWith("scheduled");
});

it("asks which project when it runs in several", async () => {
  const { press } = await created({ targets: ["web", "api"] });
  press("Run now");
  expect(runNow).not.toHaveBeenCalled();
  expect(open).toHaveBeenCalledWith({ id: "refresh", project: null, host: null, run: true });
});

it("opens in the project's tab it was made in, and runs one with no project where it lives", async () => {
  (await created({ targets: ["web"] }, { tab: "web" })).press("Open");
  expect(open).toHaveBeenCalledWith({ id: "refresh", project: "web", host: "web" });
  expect(app.openProjectDetailView).toHaveBeenCalledWith("web", "automations");
  success.mockClear();
  (await created({}, { host: "abcdef01" })).press("Run now");
  expect(runNow).toHaveBeenCalledWith("peer-abcdef01-", "refresh");
});

it("offers no way to a page the project's own window doesn't have", async () => {
  mirror.project = "web";
  expect((await created({ targets: ["api"] })).labels).toEqual(["Run now"]);
  success.mockClear();
  expect((await created({ targets: ["web"] })).labels).toEqual(["Run now", "Open"]);
});

it("switches an edited one on only when asked, wherever it now runs", async () => {
  const saved = { id: "j", draft: draft({ targets: ["web", "api"] }), everywhere };
  await afterJobSaved({ ...saved, before: off, turnOn: true });
  expect(setEnabled.mock.calls).toEqual([["web", "j", true], ["api", "j", true]]);
  setEnabled.mockClear();
  await afterJobSaved({ ...saved, before: off, turnOn: false });
  expect(setEnabled.mock.calls).toEqual([["web", "j", false], ["api", "j", false]]);
  setEnabled.mockClear();
  await afterJobSaved({ ...saved, before: { ...off, enabled: true }, turnOn: false });
  await afterJobSaved({ ...saved, before: { ...off, valid: false }, turnOn: false });
  expect(setEnabled).not.toHaveBeenCalled();
  expect(success).toHaveBeenLastCalledWith("Automation updated");
});
