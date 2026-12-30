import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ addingProject: vi.fn(), browseFolder: vi.fn(async () => "") }));

// `then` must stay undefined: a function there makes the mocked module thenable
// and vitest awaits it forever.
vi.mock("../../bridge/commands", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) =>
      prop === "then"
        ? undefined
        : prop === "AddingProject"
          ? mocks.addingProject
          : prop === "BrowseFolder"
            ? mocks.browseFolder
            : vi.fn(),
  }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : vi.fn()),
  }));

import { useAppStore } from "./app";

const store = () => useAppStore.getState();

beforeEach(() => {
  vi.clearAllMocks();
  useAppStore.setState({ addProjectTarget: null, addProjectStart: null });
});

describe("the first step of adding a project", () => {
  it("is taken by opening Add project", () => {
    store().addProject();
    expect(mocks.addingProject).toHaveBeenCalledTimes(1);
  });

  it("is taken by a way in, even when no folder is picked", async () => {
    await store().pickAddProjectKind("local");
    expect(mocks.browseFolder).toHaveBeenCalled();
    expect(mocks.addingProject).toHaveBeenCalledTimes(1);
  });

  it("is not taken by connecting something, or by adding on another computer", async () => {
    store().connectComputer();
    store().connectPhone();
    store().openServers();
    store().setUpLinuxHost();
    store().addProjectForPeer("aabbccdd", "studio");
    await store().pickAddProjectKind("clone");
    expect(mocks.addingProject).not.toHaveBeenCalled();
  });
});
