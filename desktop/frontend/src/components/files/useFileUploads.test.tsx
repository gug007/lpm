// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pick: vi.fn(async () => [] as string[]),
  put: vi.fn(async (..._args: unknown[]) => null),
  list: vi.fn(async () => [{ name: "logo.png", isDir: false }]),
  peer: { slug: "a1b2c3d4", alias: "Studio", connected: true, supportsFilePut: true },
  error: vi.fn(),
}));
vi.mock("../../../bridge/commands", () => ({
  PickFiles: mocks.pick,
  PeerPutFile: mocks.put,
  ListDirEntries: mocks.list,
  PeerState: async () => ({ peers: [mocks.peer] }),
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../notifications/toast", () => ({ toast: { error: mocks.error, loading: vi.fn(), dismiss: vi.fn() } }));

import { canUpload, useFileUploads, type FileUploads } from "./useFileUploads";

const ROOT = "/@peer-a1b2c3d4/Users/sam/shop";
const load = vi.fn(async () => {});
const expandDirs = vi.fn();
let uploads: FileUploads;
let root: Root;

function Probe() {
  uploads = useFileUploads({ root: ROOT, load, expandDirs });
  return null;
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.assign(mocks.peer, { connected: true, supportsFilePut: true });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<Probe />));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

const sent = () => mocks.put.mock.calls.map(([slug, base, rel, path, replace]) => [slug, base, rel, path, replace]);

it("is only for a project whose files are on another computer", () => {
  expect(canUpload({ root: ROOT, isRemote: false })).toBe(true);
  expect(canUpload({ root: ROOT, isRemote: true })).toBe(false);
  expect(canUpload({ root: "/Users/sam/shop", isRemote: false })).toBe(false);
  expect(canUpload(undefined)).toBe(false);
});

it("sends the picked files into the folder and selects them there", async () => {
  mocks.pick.mockResolvedValueOnce(["/tmp/a.png", "/tmp/b.png"]);
  await act(async () => uploads.pick("src/assets"));
  expect(sent()).toEqual([
    ["a1b2c3d4", "/Users/sam/shop", "src/assets/a.png", "/tmp/a.png", false],
    ["a1b2c3d4", "/Users/sam/shop", "src/assets/b.png", "/tmp/b.png", false],
  ]);
  expect(expandDirs).toHaveBeenCalledWith(["src", "src/assets"]);
  expect(load).toHaveBeenCalledWith("src/assets");
  expect(uploads.arrived).toEqual(["src/assets/a.png", "src/assets/b.png"]);
});

it("asks before it replaces a file, and can leave that one out", async () => {
  await act(async () => uploads.send("", ["/tmp/logo.png", "/tmp/b.png"]));
  expect(uploads.question?.taken).toEqual(["logo.png"]);
  expect(mocks.put).not.toHaveBeenCalled();
  await act(async () => uploads.answer("skip"));
  expect(sent().map((call) => call[2])).toEqual(["b.png"]);

  await act(async () => uploads.send("", ["/tmp/logo.png", "/tmp/b.png"]));
  await act(async () => uploads.answer("replace"));
  expect(sent().slice(1).map((call) => [call[2], call[4]])).toEqual([["logo.png", true], ["b.png", false]]);

  await act(async () => uploads.send("", ["/tmp/logo.png"]));
  await act(async () => uploads.answer("cancel"));
  expect(uploads.question).toBeNull();
  expect(mocks.put).toHaveBeenCalledTimes(3);
});

it("says why it can't before the file dialog opens", async () => {
  mocks.peer.supportsFilePut = false;
  await act(async () => uploads.pick(""));
  expect(mocks.error).toHaveBeenCalledWith("Update lpm on Studio to upload files to it");
  expect(mocks.pick).not.toHaveBeenCalled();
});

it("names the files that didn't make it and still selects the rest", async () => {
  mocks.put.mockRejectedValueOnce("a.png is read-only");
  await act(async () => uploads.send("", ["/tmp/a.png", "/tmp/b.png"]));
  expect(mocks.error).toHaveBeenCalledWith("Couldn't upload a file", { description: "a.png: a.png is read-only" });
  expect(uploads.arrived).toEqual(["b.png"]);
});
