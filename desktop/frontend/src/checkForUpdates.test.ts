import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const said: { kind: string; title: string; options: { id?: string; description?: string } }[] = [];
  const say = (kind: string) => (title: string, options: { id?: string; description?: string }) =>
    void said.push({ kind, title, options });
  return {
    said,
    toast: Object.assign(say("default"), {
      success: say("success"),
      info: say("info"),
      error: say("error"),
      loading: say("loading"),
    }),
    check: vi.fn(),
  };
});

vi.mock("./notifications/toast", () => ({ toast: mocks.toast }));
vi.mock("../bridge/commands", () => ({ CheckForUpdate: mocks.check }));

import { checkForUpdates } from "./checkForUpdates";
import { isPutOff, skipVersion, useUpdatePutOff } from "./store/updatePutOff";
import { useUpdateCheck } from "./store/updateCheck";
import { IDLE_UPDATE_INSTALL, useUpdateInstallState } from "./store/updateInstall";

const last = () => mocks.said.at(-1)!;
const upToDate = { updateAvail: false, currentVersion: "2.16.1", latestVersion: "2.16.1", channel: "stable" };

beforeEach(() => {
  mocks.said.length = 0;
  mocks.check.mockReset();
  useUpdateCheck.setState({ info: null, checkedAt: 0 });
  useUpdateInstallState.setState(IDLE_UPDATE_INSTALL);
});

describe("checkForUpdates", () => {
  it("says what it found and keeps it for the sidebar and Settings", async () => {
    mocks.check.mockResolvedValueOnce({ updateAvail: true, latestVersion: "2.17.0" });
    await checkForUpdates();
    expect(last()).toMatchObject({ kind: "default", title: "lpm 2.17.0 is available" });
    expect(useUpdateCheck.getState().info?.latestVersion).toBe("2.17.0");
  });

  it("offers a version again that was put off, as it was asked for", async () => {
    skipVersion("2.17.0");
    mocks.check.mockResolvedValueOnce({ updateAvail: true, latestVersion: "2.17.0" });
    await checkForUpdates();
    expect(isPutOff(useUpdatePutOff.getState(), "2.17.0", Date.now())).toBe(false);
  });

  it("names the version it calls up to date", async () => {
    mocks.check.mockResolvedValueOnce(upToDate);
    await checkForUpdates();
    expect(last()).toMatchObject({
      kind: "success",
      title: "lpm is up to date",
      options: { description: "2.16.1 is the newest version." },
    });
  });

  it("doesn't call a Beta build the newest stable version", async () => {
    mocks.check.mockResolvedValueOnce({ ...upToDate, currentVersion: "2.18.0", rollbackAvail: true });
    await checkForUpdates();
    expect(last().options.description).toBe("You have 2.18.0, newer than the latest stable version.");
  });

  it("reads no answer, as Demo Mode gives, as up to date", async () => {
    mocks.check.mockResolvedValueOnce(null);
    await checkForUpdates();
    expect(last()).toMatchObject({ kind: "success", title: "lpm is up to date" });
  });

  it("says why it couldn't check, and can be asked again", async () => {
    mocks.check.mockRejectedValueOnce("Couldn't reach GitHub. Check your connection.").mockResolvedValueOnce(upToDate);
    await checkForUpdates();
    expect(last()).toMatchObject({
      kind: "error",
      title: "Couldn't check for updates",
      options: { description: "Couldn't reach GitHub. Check your connection." },
    });
    await checkForUpdates();
    expect(last().title).toBe("lpm is up to date");
  });

  it("asked again meanwhile, shows the check that's running", async () => {
    let found = (_: unknown) => {};
    mocks.check.mockReturnValueOnce(new Promise((resolve) => (found = resolve)));
    const first = checkForUpdates();
    const second = checkForUpdates();
    expect(mocks.said.map((s) => s.title)).toEqual(["Checking for updates…", "Checking for updates…"]);
    expect(mocks.check).toHaveBeenCalledTimes(1);
    found(upToDate);
    await Promise.all([first, second]);
    expect(mocks.said).toHaveLength(3);
    expect(new Set(mocks.said.map((s) => s.options.id)).size).toBe(1);
  });

  it.each([
    ["downloading", "lpm 2.17.0 is downloading. lpm restarts once it's ready."],
    ["installing", "lpm 2.17.0 is downloaded and installing. lpm restarts in a moment."],
  ] as const)("doesn't check while an update is %s, and says so", async (phase, description) => {
    useUpdateCheck.setState({ info: { ...upToDate, updateAvail: true, latestVersion: "2.17.0" } as never });
    useUpdateInstallState.setState({ active: true, phase });
    await checkForUpdates();
    expect(last()).toMatchObject({ kind: "info", title: "lpm is already updating", options: { description } });
    expect(mocks.check).not.toHaveBeenCalled();
  });

  it("says what a scheduled update waits for", async () => {
    useUpdateInstallState.setState({ scheduled: { version: "2.17.0", waiting: "2 agents in api" } });
    await checkForUpdates();
    expect(last()).toMatchObject({
      title: "lpm 2.17.0 installs when done",
      options: { description: "Waiting for 2 agents in api." },
    });
    expect(mocks.check).not.toHaveBeenCalled();
  });
});
