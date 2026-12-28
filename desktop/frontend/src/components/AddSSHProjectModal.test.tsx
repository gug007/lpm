// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SshTarget } from "../peer/sshTarget";

const mocks = vi.hoisted(() => ({
  state: {
    sshModalOpen: true,
    sshPrefill: null as SshTarget | null,
    addingSSHProject: false,
    closeSSHModal: vi.fn(),
    addSSHProject: vi.fn(),
    setUpLinuxHost: vi.fn(),
  },
  hosts: vi.fn(),
  folders: vi.fn(),
  taken: new Set<string>(),
}));
vi.mock("../store/app", () => ({ useAppStore: (select: (s: unknown) => unknown) => select(mocks.state) }));
vi.mock("../copyToClipboard", () => ({ copyToClipboard: vi.fn() }));
vi.mock("../../bridge/commands", () => ({
  ListSSHHosts: mocks.hosts,
  SSHListFolders: mocks.folders,
  CancelSSHListFolders: async () => null,
  FreeProjectName: async (name: string) => (mocks.taken.has(name) ? `${name}-2` : name),
}));

import { AddSSHProjectModal } from "./AddSSHProjectModal";

let root: Root;
beforeEach(() => {
  mocks.state.sshPrefill = null;
  mocks.taken = new Set();
  mocks.hosts.mockResolvedValue([]);
  mocks.state.addSSHProject.mockResolvedValue(undefined);
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

const open = () => act(async () => root.render(<AddSSHProjectModal />));
const field = (id: string) => document.getElementById(`ssh-${id}`) as HTMLInputElement;
const note = (id: string) => document.getElementById(`ssh-${id}-note`)?.textContent;
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === label || b.getAttribute("aria-label") === label)!;
const type = (id: string, text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(id), text);
    field(id).dispatchEvent(new Event("input", { bubbles: true }));
  });
const leave = (id: string) =>
  act(async () => {
    field(id).dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  });
const submit = () =>
  act(async () => {
    button("Add project").form!.requestSubmit();
    await new Promise((resolve) => setTimeout(resolve, 5));
  });

/** What a refused submit says comes in a timer of its own. */
const said = (check: () => void) =>
  vi.waitFor(async () => {
    await act(async () => {});
    check();
  });

it("names the project after its folder until the person names it", async () => {
  mocks.taken.add("api");
  await open();
  await type("host", "staging");
  await type("user", "deploy");
  expect(field("name").value).toBe("deploy-staging");
  expect(note("name")).toBeUndefined();

  await type("dir", "/srv/web");
  expect(field("name").value).toBe("web");
  expect(note("name")).toBe("Taken from the folder. Change it if you like.");

  await type("dir", "/srv/api");
  expect(field("name").value).toBe("api-2");
  expect(note("name")).toContain("“api” is taken");

  await type("name", "Storefront");
  await type("dir", "/srv/shop");
  expect(field("name").value).toBe("Storefront");
  expect(note("name")).toBeUndefined();

  await type("name", "");
  await leave("name");
  expect(field("name").value).toBe("shop");
});

it("says a refused name at the name, and anything else on top", async () => {
  await open();
  await type("host", "staging");
  await type("user", "deploy");
  await type("dir", "/srv/web");
  mocks.state.addSSHProject.mockRejectedValueOnce(new Error('project "web" already exists'));
  await submit();
  await said(() => expect(note("name")).toBe("A project named “web” already exists. Choose another name."));
  expect(document.activeElement).toBe(field("name"));

  mocks.state.addSSHProject.mockRejectedValueOnce("disk is full");
  await type("name", "web3");
  await submit();
  await said(() => expect(document.body.textContent).toContain("Couldn't add the SSH project. disk is full"));
  expect(mocks.state.addSSHProject).toHaveBeenLastCalledWith({
    name: "web3",
    host: "staging",
    user: "deploy",
    port: 22,
    key: "",
    dir: "/srv/web",
  });
});

it("browses the server once it knows which, and takes the folder picked", async () => {
  await open();
  expect(button("Fill in the host and the user to browse its folders").getAttribute("aria-disabled")).toBe("true");
  await act(async () => button("Fill in the host and the user to browse its folders").click());
  expect(mocks.folders).not.toHaveBeenCalled();

  await type("host", "staging");
  await type("user", "deploy");
  await type("port", "2222");
  await type("dir", "/srv");
  expect(mocks.folders).not.toHaveBeenCalled();
  mocks.folders.mockResolvedValue({ listing: { path: "/srv/web", parent: "/srv", dirs: [] } });
  await act(async () => button("Browse folders on staging").click());
  const server = { host: "staging", user: "deploy", port: 2222, key: "" };
  expect(mocks.folders).toHaveBeenCalledWith(expect.any(String), server, "/srv", true, false);

  await act(async () => button("Choose this folder").click());
  expect(field("dir").value).toBe("/srv/web");
  expect(field("name").value).toBe("web");
  expect(mocks.state.addSSHProject).not.toHaveBeenCalled();
});

it("opens on the server the setup was tried with, and fills in what the SSH config knows", async () => {
  mocks.state.sshPrefill = { host: "staging", user: "", port: 0, key: "" };
  mocks.hosts.mockResolvedValue([
    { name: "staging", hostName: "10.0.0.9", user: "deploy", port: 2222, identityFile: "~/.ssh/id" },
  ]);
  await open();
  expect(["host", "user", "port", "key"].map((id) => field(id).value)).toEqual([
    "staging",
    "deploy",
    "2222",
    "~/.ssh/id",
  ]);
  expect(document.body.textContent).toContain("staging — deploy");
  expect(mocks.state.addSSHProject).not.toHaveBeenCalled();
});

it("keeps showing the host picked until another is typed", async () => {
  mocks.hosts.mockResolvedValue([
    { name: "staging", hostName: "10.0.0.9", user: "deploy", port: 2222, identityFile: "" },
  ]);
  await open();
  await act(async () => button("Select a host…").click());
  await act(async () => button("staging — deploy").click());
  expect(field("host").value).toBe("staging");
  expect(button("staging — deploy")).toBeDefined();
  await type("host", "prod");
  expect(button("Enter manually…")).toBeDefined();
});
