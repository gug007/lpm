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
  check: vi.fn(),
  cancel: vi.fn(async () => null),
  taken: new Set<string>(),
}));
vi.mock("../store/app", () => ({ useAppStore: (select: (s: unknown) => unknown) => select(mocks.state) }));
vi.mock("../copyToClipboard", () => ({ copyToClipboard: vi.fn() }));
vi.mock("../../bridge/commands", () => ({
  ListSSHHosts: mocks.hosts,
  SSHListFolders: mocks.folders,
  CancelSSHListFolders: mocks.cancel,
  CheckSSHProject: mocks.check,
  FreeProjectName: async (name: string) => (mocks.taken.has(name) ? `${name}-2` : name),
}));

import { AddSSHProjectModal } from "./AddSSHProjectModal";

let root: Root;
beforeEach(() => {
  mocks.state.sshPrefill = null;
  mocks.taken = new Set();
  mocks.hosts.mockResolvedValue([]);
  mocks.check.mockResolvedValue({});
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
const option = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.startsWith(name))!;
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
  await act(async () => option("staging").click());
  expect(field("host").value).toBe("staging");
  expect(button("staging — deploy")).toBeDefined();
  await type("host", "prod");
  expect(button("Another server…")).toBeDefined();
});

it("offers the servers of the SSH config at once, to pick with the keyboard", async () => {
  mocks.hosts.mockResolvedValue([
    { name: "github.com", hostName: "github.com", user: "git", port: 22, identityFile: "" },
    { name: "devbox", hostName: "devbox.local", user: "you", port: 22, identityFile: "" },
    { name: "staging", hostName: "10.0.0.9", user: "deploy", port: 2222, identityFile: "" },
  ]);
  await open();
  const list = document.querySelector<HTMLElement>('[role="listbox"]')!;
  const press = (key: string) =>
    act(async () => {
      document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    });
  const current = () => document.getElementById(list.getAttribute("aria-activedescendant")!)?.textContent;
  expect(document.activeElement).toBe(list);
  expect([...list.querySelectorAll('[role="option"]')].map((o) => o.textContent)).toEqual([
    "devboxyou@devbox.local",
    "stagingdeploy@10.0.0.9, port 2222",
    "Another server…",
  ]);
  expect(button("Add project").disabled).toBe(true);
  expect(field("host")).toBeNull();

  await press("End");
  expect(current()).toBe("Another server…");
  await press("ArrowUp");
  await press("Enter");
  expect(server()).toEqual(["staging", "deploy", "2222", ""]);
  expect(button("Add project").disabled).toBe(false);
  expect(document.querySelector('[role="listbox"]')).toBeNull();

  await act(async () => button("staging — deploy").click());
  await press("Escape");
  expect(document.querySelector('[role="listbox"]')).toBeNull();
  expect(mocks.state.closeSSHModal).not.toHaveBeenCalled();
  await act(async () => button("staging — deploy").click());
  await act(async () => option("Another server…").click());
  expect(server()).toEqual(["", "", "", ""]);
});

const paste = (text: string) =>
  act(async () => {
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.assign(event, { clipboardData: { getData: () => text } });
    field("host").dispatchEvent(event);
  });
const server = () => ["host", "user", "port", "key"].map((id) => field(id).value);

it("takes a pasted ssh command apart and says where the fields came from", async () => {
  await open();
  await paste("ssh -p 2222 deploy@web-1");
  expect(server()).toEqual(["web-1", "deploy", "2222", ""]);
  expect(note("host")).toBe("From “ssh -p 2222 deploy@web-1”");
  expect(field("name").value).toBe("deploy-web-1");
  await type("host", "web-2");
  expect(note("host")).toBeUndefined();
});

it("takes one that was typed too, replacing only what it names", async () => {
  await open();
  await type("user", "sam");
  await type("key", "~/.ssh/mine");
  await type("host", "web-1:2222");
  await leave("host");
  expect(server()).toEqual(["web-1", "sam", "2222", "~/.ssh/mine"]);
  await type("host", "staging");
  await leave("host");
  expect(field("host").value).toBe("staging");
  expect(note("host")).toBeUndefined();
});

it("refuses a command it can't keep whole", async () => {
  await open();
  await paste("ssh -J jump deploy@web-1");
  await said(() => expect(note("host")).toContain("lpm can't keep -J here"));
  expect(field("host").value).toBe("ssh -J jump deploy@web-1");
  expect(field("user").value).toBe("");
});

const fill = async () => {
  await open();
  await type("host", "web-1");
  await type("user", "admin");
  await type("dir", "/srv/storefront");
};
const pressed = (label: string) =>
  act(async () => {
    button(label).click();
    await new Promise((resolve) => setTimeout(resolve, 5));
  });

it("keeps the form open when the server refuses the login, and adds it anyway when told to", async () => {
  mocks.check.mockResolvedValue({ fault: { field: "user", words: "web-1 answered but refused the login." } });
  await fill();
  await submit();
  const ssh = { host: "web-1", user: "admin", port: 0, key: "", dir: "/srv/storefront" };
  expect(mocks.check).toHaveBeenCalledWith(expect.any(String), ssh, false);
  expect(document.querySelector('[role="alert"]')?.textContent).toBe("web-1 answered but refused the login.");
  expect(field("user").getAttribute("aria-invalid")).toBe("true");
  expect(field("dir").getAttribute("aria-invalid")).toBe("false");
  expect(button("Try again")).toBeDefined();
  expect(mocks.state.addSSHProject).not.toHaveBeenCalled();

  await pressed("Add anyway");
  expect(mocks.check).toHaveBeenCalledTimes(1);
  expect(mocks.state.addSSHProject).toHaveBeenCalledWith(expect.objectContaining({ name: "storefront", port: 22 }));
});

it("marks a folder that isn't there until it is another one", async () => {
  mocks.check.mockResolvedValueOnce({ fault: { field: "dir", words: "There is no folder /srv/storefront on web-1." } });
  await fill();
  await submit();
  expect(field("dir").getAttribute("aria-invalid")).toBe("true");
  await type("dir", "/srv/shop");
  expect(field("dir").getAttribute("aria-invalid")).toBe("false");
  expect(document.querySelector('[role="alert"]')).toBeNull();
  await submit();
  expect(mocks.state.addSSHProject).toHaveBeenCalledOnce();
});

it("asks about a new server's fingerprint, then goes on", async () => {
  mocks.check.mockResolvedValueOnce({ needs: { kind: "trustHost", keyType: "ED25519", fingerprint: "SHA256:abc" } });
  await fill();
  await submit();
  expect(document.body.textContent).toContain("SHA256:abc");
  expect(mocks.state.addSSHProject).not.toHaveBeenCalled();
  await pressed("Trust and continue");
  expect(mocks.check).toHaveBeenLastCalledWith(expect.any(String), expect.anything(), true);
  expect(mocks.state.addSSHProject).toHaveBeenCalledOnce();
});

it("says it is connecting, and stops when the form closes", async () => {
  mocks.check.mockReturnValueOnce(new Promise(() => {}));
  await fill();
  await submit();
  expect(button("Connecting…").disabled).toBe(true);
  const id = mocks.check.mock.calls[0][0];
  mocks.state.sshModalOpen = false;
  await open();
  mocks.state.sshModalOpen = true;
  expect(mocks.cancel).toHaveBeenCalledWith(id);
});
