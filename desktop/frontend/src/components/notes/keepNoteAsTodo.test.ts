import { beforeEach, describe, expect, it, vi } from "vitest";
import type { notes } from "../../../bridge/models";

const calls = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn(), keep: vi.fn(async () => true), failed: vi.fn() }));
vi.mock("../../../bridge/commands", () => ({ NotesReadAttachment: calls.read, SaveClipboardImage: calls.write }));
vi.mock("../../todoKeep", () => ({ keepWordsAsTodo: calls.keep, todoNotSaved: calls.failed }));

import { keepNoteAsTodo } from "./keepNoteAsTodo";

const note = (text: string, ...files: [string, string][]) =>
  ({ id: "n", text, attachments: files.map(([hash, mimeType]) => ({ hash, mimeType, name: hash, size: 1 })) }) as unknown as notes.Message;

beforeEach(() => {
  vi.clearAllMocks();
  calls.read.mockImplementation(async (_project: string, hash: string) => `bytes of ${hash}`);
  calls.write.mockImplementation(async (bytes: string) => `/tmp/${bytes.slice(9)}.png`);
});

describe("saving a note as a to-do", () => {
  it("files its text under the tab's project", async () => {
    await keepNoteAsTodo("shop", "shop-2", note("Split PlanCard\n"));
    expect(calls.keep).toHaveBeenCalledWith("shop-2", "Split PlanCard");
  });

  it("takes its pictures along, and not its other files", async () => {
    await keepNoteAsTodo("shop", "shop-2", note("Fix this", ["a", "image/png"], ["log", "text/plain"], ["logo", "image/svg+xml"], ["my b", "image/jpeg"]));
    expect(calls.read).toHaveBeenCalledWith("shop", "a");
    expect(calls.write.mock.calls).toEqual([["bytes of a", "image/png"], ["bytes of my b", "image/jpeg"]]);
    expect(calls.keep).toHaveBeenCalledWith("shop-2", 'Fix this\n/tmp/a.png "/tmp/my b.png"');
  });

  it("says so when a picture can't be read, and saves nothing", async () => {
    calls.read.mockRejectedValueOnce("gone");
    await keepNoteAsTodo("shop", "shop-2", note("Fix this", ["a", "image/png"]));
    expect(calls.failed).toHaveBeenCalledWith("gone");
    expect(calls.keep).not.toHaveBeenCalled();
  });
});
