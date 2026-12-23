import { beforeEach, describe, expect, it, vi } from "vitest";
import { GitImageVersion } from "../../../bridge/commands";
import { PEER_UPLOAD_MAX_BYTES } from "../../peer/markers";
import { isChangedImage, readImageVersion, type ImageReview } from "./changedImage";

vi.mock("../../../bridge/commands", () => ({ GitImageVersion: vi.fn() }));

const read = vi.mocked(GitImageVersion);
const review: ImageReview = { root: "/p/app", mode: "working", base: "" };
const PEER_ROOT = "/@peer-ab12cd34/Users/them/app";

beforeEach(() => {
  read.mockReset();
  read.mockResolvedValue({ state: "absent" });
});

it("knows a picture by its name", () => {
  expect(["a.png", "b.JPG", "c.svg", "d.avif", "e.ico", "f.webp"].every(isChangedImage)).toBe(true);
  expect(["a.pdf", "b.ts", "png", "c.png.txt"].some(isChangedImage)).toBe(false);
});

describe("readImageVersion", () => {
  it("doesn't ask for a side the change can't have", async () => {
    expect(await readImageVersion(review, { path: "a.png", status: "added" }, "old")).toEqual({ state: "absent" });
    expect(await readImageVersion(review, { path: "a.png", status: "deleted" }, "new")).toEqual({ state: "absent" });
    expect(read).not.toHaveBeenCalled();
  });

  it("asks for the version the review compares", async () => {
    const file = { path: "new.png", status: "renamed", oldPath: "old.png" };
    await readImageVersion({ root: "/p/app", mode: "base", base: "abc^", head: "abc" }, file, "old");
    expect(read).toHaveBeenCalledWith("/p/app", file, "old", "base", "abc^", "abc", 25 * 1024 * 1024);
  });

  it("asks a paired computer for no more than one message holds", async () => {
    await readImageVersion({ ...review, root: PEER_ROOT }, { path: "a.png" }, "new");
    expect(read.mock.calls[0][6]).toBe(PEER_UPLOAD_MAX_BYTES);
  });

  it("says when the paired computer's lpm can't do this yet", async () => {
    read.mockRejectedValue("command git_image_version not found");
    const version = await readImageVersion({ ...review, root: PEER_ROOT }, { path: "a.png" }, "new");
    expect(version).toEqual({ state: "failed", message: expect.stringMatching(/^Update lpm on /) });
  });

  it("passes on what went wrong", async () => {
    read.mockRejectedValue(new Error("bad object"));
    expect(await readImageVersion(review, { path: "a.png" }, "old")).toEqual({ state: "failed", message: "bad object" });
  });
});
