// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  commands: {} as Record<string, ReturnType<typeof vi.fn>>,
  start: vi.fn(),
  addLocalFolder: vi.fn(),
  createRemoteProjectFromFolder: vi.fn(),
}));

vi.mock("../store/app", async () => {
  const { create: makeStore } = await vi.importActual<typeof import("zustand")>("zustand");
  const useAppStore = makeStore(() => ({
    cloneModalOpen: true,
    projects: [] as { name: string }[],
    addProjectTarget: null as { slug: string; alias: string } | null,
    closeAddCloneModal: () => useAppStore.setState({ cloneModalOpen: false }),
    addLocalFolder: mocks.addLocalFolder,
    createRemoteProjectFromFolder: mocks.createRemoteProjectFromFolder,
  }));
  return { useAppStore };
});
vi.mock("../store/settings", () => ({
  getSettings: () => ({ defaultProjectDirectory: "/Users/ana/Projects" }),
}));
vi.mock("../../bridge/commands", () =>
  new Proxy(
    {},
    {
      has: () => true,
      get: (_t, prop: string) =>
        prop === "then" ? undefined : (mocks.commands[prop] ??= vi.fn().mockResolvedValue(true)),
    },
  ),
);
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, BrowserOpenURL: vi.fn() }));
vi.mock("./SignInTerminal", () => ({
  SignInTerminal: ({ command, cwd }: { command: string; cwd: string }) => <pre>{`${cwd} $ ${command}`}</pre>,
}));

import { AddCloneRepoModal } from "./AddCloneRepoModal";
import { useCloneOffer } from "../clone/cloneOffer";
import { useCloneRuns } from "../clone/cloneRuns";
import type { CloneRequest } from "../clone/performClone";
import { useAppStore } from "../store/app";

let container: HTMLDivElement;
let root: Root;

function button(text: string): HTMLButtonElement {
  const found = [...document.body.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
  if (!found) throw new Error(`no button "${text}"`);
  return found;
}

function input(placeholder: string): HTMLInputElement {
  return document.body.querySelector<HTMLInputElement>(`input[placeholder="${placeholder}"]`)!;
}

const setInputValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;

async function type(el: HTMLInputElement, value: string) {
  await act(async () => {
    setInputValue.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function paste(el: HTMLInputElement, text: string): Promise<boolean> {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: { getData: () => text } });
  await act(async () => {
    el.select();
    el.dispatchEvent(event);
  });
  return event.defaultPrevented;
}

const settle = () => act(async () => new Promise((done) => setTimeout(done, 300)));

function foldersThere(...paths: string[]) {
  mocks.commands.ListDirs = vi.fn((path: string) =>
    paths.includes(path) ? Promise.resolve({ path, parent: null, dirs: [] }) : Promise.reject(new Error("cannot open")),
  );
}

async function submit() {
  await act(async () => button("Clone repository").click());
  await act(async () => {});
}

async function startClone(): Promise<CloneRequest> {
  await submit();
  expect(mocks.start).toHaveBeenCalledTimes(1);
  return mocks.start.mock.calls[0][0] as CloneRequest;
}

const REQUEST: CloneRequest = {
  url: "https://github.com/acme/billing-core",
  branch: "next",
  destParent: "/Users/ana/Code",
  name: "billing",
  target: null,
};
const REFUSED = "The repository asked for a sign-in, and git can't ask you for one here.";

async function comesBack(error: string, over: Partial<CloneRequest> = {}) {
  await act(async () => useAppStore.setState({ cloneModalOpen: false }));
  await act(async () => {
    const request = { ...REQUEST, ...over };
    useCloneRuns.setState({ failed: { request, error } });
    useAppStore.setState({ cloneModalOpen: true, addProjectTarget: request.target });
  });
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  useCloneOffer.setState({ dismissed: [], prefillBranch: "", prefillUrl: "https://github.com/acme/storefront.git" });
  useCloneRuns.setState({ runs: [], failed: null, start: mocks.start });
  useAppStore.setState({ cloneModalOpen: true, projects: [], addProjectTarget: null });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<AddCloneRepoModal />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  for (const k of Object.keys(mocks.commands)) delete mocks.commands[k];
  vi.clearAllMocks();
});

describe("AddCloneRepoModal", () => {
  it("opens filled in from the clipboard offer", () => {
    expect(input("https://github.com/owner/repo.git").value).toBe("https://github.com/acme/storefront.git");
    expect(input("my-repo").value).toBe("storefront");
    expect(input("Pick a parent folder…").value).toBe("/Users/ana/Projects");
  });

  it("closes as soon as the clone starts", async () => {
    expect(await startClone()).toEqual({
      url: "https://github.com/acme/storefront.git",
      branch: "",
      destParent: "/Users/ana/Projects",
      name: "storefront",
      target: null,
    });
    expect(useAppStore.getState().cloneModalOpen).toBe(false);
  });

  it("clones on the paired computer it was opened for", async () => {
    const target = { slug: "aaaa1111", alias: "Office PC" };
    act(() => useAppStore.setState({ addProjectTarget: target }));
    expect(await startClone()).toMatchObject({ name: "storefront", target });
  });

  it("comes back as it was filled in, with why the clone failed", async () => {
    await comesBack("Repository not found. Check the URL and your access.");
    expect(document.body.textContent).toContain("Couldn't clone the repository. Repository not found.");
    expect(document.body.textContent).not.toContain("Use SSH address");
    expect(input("https://github.com/owner/repo.git").value).toBe("https://github.com/acme/billing-core");
    expect(input("main").value).toBe("next");
    expect(input("my-repo").value).toBe("billing");
    expect(input("Pick a parent folder…").value).toBe("/Users/ana/Code");
    expect(await startClone()).toEqual(REQUEST);
  });

  it("clones a refused repository again over SSH", async () => {
    await comesBack(REFUSED);
    expect(document.body.textContent).toContain("This repository needs a sign-in.");
    await act(async () => button("Use SSH address").click());
    await act(async () => {});
    expect(mocks.start).toHaveBeenCalledWith({ ...REQUEST, url: "git@github.com:acme/billing-core.git" });
  });

  it("signs in to the site in a terminal and keeps what was typed", async () => {
    await comesBack(REFUSED, { url: "https://gitlab.com/acme/billing-core" });
    await act(async () => button("Sign in to GitLab").click());
    expect(document.querySelector("pre")?.textContent).toBe("/Users/ana/Code $ glab auth login");
    expect(input("my-repo").value).toBe("billing");
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it("signs in on the paired computer the clone was for", async () => {
    await comesBack(REFUSED, { target: { slug: "aaaa1111", alias: "Office Mac" } });
    await act(async () => button("Sign in to GitHub").click());
    expect(document.querySelector("pre")?.textContent).toBe("/@peer-aaaa1111/Users/ana/Code $ gh auth login");
  });

  it("points to the GitHub CLI where there is none", async () => {
    mocks.commands.CheckGHCLI = vi.fn().mockResolvedValue(false);
    await comesBack(REFUSED);
    expect(button("Get the GitHub CLI to sign in")).toBeTruthy();
  });

  it("names the address an owner/repo stands for, and clones it", async () => {
    await type(input("https://github.com/owner/repo.git"), "acme/billing-api");
    expect(document.body.textContent).toContain("Clones https://github.com/acme/billing-api");
    expect(input("my-repo").value).toBe("billing-api");
    expect(await startClone()).toMatchObject({ url: "https://github.com/acme/billing-api" });
  });

  it("says under the field, on leaving it, that the text is no repository", async () => {
    const url = input("https://github.com/owner/repo.git");
    await type(url, "my shop");
    await act(async () => {
      url.focus();
      url.blur();
    });
    expect(url.getAttribute("aria-invalid")).toBe("true");
    expect(url.parentElement?.textContent).toContain("This isn't a repository.");
    await submit();
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it("keeps a name that is a project already, or is being cloned", async () => {
    act(() => useAppStore.setState({ projects: [{ name: "storefront" }] as never }));
    await submit();
    expect(document.body.textContent).toContain("You already have a project called storefront.");
    await type(input("my-repo"), "billing");
    act(() => useCloneRuns.setState({ runs: [{ id: "c1", request: REQUEST, progress: null, cancelling: false }] }));
    await submit();
    expect(document.body.textContent).toContain("billing is already being cloned.");
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it("turns a pasted git clone command into its address and branch", async () => {
    const url = input("https://github.com/owner/repo.git");
    expect(await paste(url, "git clone -b next git@github.com:acme/billing-api.git\ncd billing-api")).toBe(true);
    expect(url.value).toBe("git@github.com:acme/billing-api.git");
    expect(input("main").value).toBe("next");
    expect(input("my-repo").value).toBe("billing-api");
  });

  it("leaves pasting an address to the field", async () => {
    expect(await paste(input("https://github.com/owner/repo.git"), "https://github.com/acme/api.git")).toBe(false);
  });

  it("adds https:// to a typed address, on leaving the field and on submit", async () => {
    const url = input("https://github.com/owner/repo.git");
    await type(url, "github.com/acme/billing-api");
    expect(input("my-repo").value).toBe("billing-api");
    await act(async () => {
      url.focus();
      url.blur();
    });
    expect(url.value).toBe("https://github.com/acme/billing-api");
    expect(await startClone()).toMatchObject({ url: "https://github.com/acme/billing-api" });
  });

  it("names the folder the clone goes into", async () => {
    expect(document.body.textContent).toContain("Clones into ~/Projects/storefront");
    await type(input("my-repo"), "Shop Two");
    expect(document.body.textContent).toContain("Clones into ~/Projects/shop-two");
  });

  it("marks the name when its folder is taken, and clears it for a free one", async () => {
    foldersThere("/Users/ana/Projects/shop");
    const name = input("my-repo");
    await type(name, "shop");
    await settle();
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("~/Projects/shop already exists.");
    await submit();
    expect(mocks.start).not.toHaveBeenCalled();

    await type(name, "shop-2");
    expect(document.querySelector('[role="alert"]')).toBeNull();
    await startClone();
  });

  it("adds the folder that is there as a project instead", async () => {
    foldersThere("/Users/ana/Projects/storefront");
    mocks.addLocalFolder.mockResolvedValue({ name: "storefront" });
    await type(input("my-repo"), "storefront");
    await act(async () => button("Clone repository").click());
    await act(async () => button("add that folder as a project").click());
    expect(mocks.addLocalFolder).toHaveBeenCalledWith("/Users/ana/Projects/storefront");
    expect(useAppStore.getState()).toMatchObject({ selected: "storefront", cloneModalOpen: false });
  });

  it("looks for the folder on the paired computer the clone is for", async () => {
    foldersThere("/@peer-aaaa1111/Users/ana/Projects/storefront");
    act(() => useAppStore.setState({ addProjectTarget: { slug: "aaaa1111", alias: "Office Mac" } }));
    await settle();
    await act(async () => button("add that folder as a project").click());
    expect(mocks.createRemoteProjectFromFolder).toHaveBeenCalledWith("/Users/ana/Projects/storefront");
  });
});
