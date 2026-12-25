// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ list: vi.fn(), cancel: vi.fn(async (_id: string) => null) }));
vi.mock("../../../bridge/commands", () => ({ SSHListFolders: mocks.list, CancelSSHListFolders: mocks.cancel }));
vi.mock("../../copyToClipboard", () => ({ copyToClipboard: vi.fn() }));

import { SshFolderBrowserModal } from "./SshFolderBrowserModal";

const ssh = { host: "staging", user: "deploy", port: 2222, key: "" };
const srv = { path: "/srv", parent: "/", dirs: ["api", "web"], total: 2, readable: true };
const onChoose = vi.fn();
const onClose = vi.fn();
let root: Root;

beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

const text = () => document.body.textContent;
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label)!;
const click = (label: string) => act(async () => button(label).click());
const open = (startPath = "") =>
  act(async () =>
    root.render(<SshFolderBrowserModal ssh={ssh} startPath={startPath} onChoose={onChoose} onClose={onClose} />),
  );

it("starts at the folder already typed, opens others and hands back the one chosen", async () => {
  mocks.list
    .mockResolvedValueOnce({ listing: { ...srv, note: "There is no folder /srv/old on staging." } })
    .mockResolvedValueOnce({ listing: { path: "/srv/web", parent: "/srv", dirs: [], total: 0, readable: true } });
  await open("/srv/old");
  expect(mocks.list).toHaveBeenCalledWith(expect.any(String), ssh, "/srv/old", true, false);
  expect(text()).toContain("Choose a folder on staging");
  expect(text()).toContain("There is no folder /srv/old on staging.");

  await click("web");
  expect(mocks.list).toHaveBeenLastCalledWith(expect.any(String), ssh, "/srv/web", false, false);
  expect(text()).toContain("No subfolders here.");
  await click("Choose this folder");
  expect(onChoose).toHaveBeenCalledWith("/srv/web");
});

it("asks before trusting a server this computer doesn't know", async () => {
  mocks.list
    .mockResolvedValueOnce({ needs: { kind: "trustHost", keyType: "ED25519", fingerprint: "SHA256:abc" } })
    .mockResolvedValueOnce({ listing: srv });
  await open();
  expect(text()).toContain("SHA256:abc");
  expect(mocks.list).toHaveBeenCalledTimes(1);

  await click("Trust and continue");
  expect(mocks.list).toHaveBeenLastCalledWith(expect.any(String), ssh, "", true, true);
  expect(text()).toContain("web");
});

it("never offers to accept a server that changed", async () => {
  mocks.list.mockResolvedValueOnce({ identity: { kind: "changed", command: "ssh-keygen -R staging" } });
  await open();
  expect(text()).toContain("ssh-keygen -R staging");
  expect(button("Trust and continue")).toBeUndefined();

  mocks.list.mockResolvedValueOnce({ listing: srv });
  await click("Try again");
  expect(mocks.list).toHaveBeenLastCalledWith(expect.any(String), ssh, "", true, false);
  expect(text()).toContain("web");
});

it("says why it couldn't, keeping the folders it has", async () => {
  mocks.list.mockRejectedValueOnce("staging asks for a password or a code");
  await open();
  expect(text()).toContain("staging asks for a password or a code");

  mocks.list.mockResolvedValueOnce({ listing: srv });
  await click("Try again");
  expect(text()).not.toContain("asks for a password");

  mocks.list.mockRejectedValueOnce("deploy isn't allowed to open /srv/api on staging.");
  await click("api");
  expect(text()).toContain("isn't allowed to open /srv/api");
  expect(button("web")).toBeDefined();
  expect(button("Try again")).toBeUndefined();
});

it("says when a folder has more than it lists", async () => {
  mocks.list.mockResolvedValueOnce({ listing: { ...srv, total: 7002 } });
  await open();
  const [shown, total] = [2, 7002].map((n) => n.toLocaleString());
  expect(text()).toContain(`Showing ${shown} of ${total} folders.`);
});

it("ends the connection when it is closed while asking", async () => {
  let answer: (v: unknown) => void = () => {};
  mocks.list.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  await open();
  expect(text()).toContain("Connecting to staging…");
  const id = mocks.list.mock.calls[0][0];
  act(() => root.render(null));
  expect(mocks.cancel).toHaveBeenCalledWith(id);
  await act(async () => answer({ listing: srv }));
});
