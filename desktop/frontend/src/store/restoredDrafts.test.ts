// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("../../bridge/commands", () => ({ RemoteSetComposerDraft: push }));

import { startComposerDraft } from "./composerDrafts";
import { tellPhoneOfDraft } from "./restoredDrafts";

beforeEach(() => {
  push.mockClear();
  localStorage.clear();
});

describe("tellPhoneOfDraft", () => {
  it("tells the phone once of a prompt kept from before a relaunch", () => {
    startComposerDraft("hk-1", "Write the release note");
    tellPhoneOfDraft("pty-1", "hk-1");
    tellPhoneOfDraft("pty-1", "hk-1");
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith("pty-1", "Write the release note");
  });

  it("says nothing for an empty input", () => {
    tellPhoneOfDraft("pty-2", "hk-2");
    expect(push).not.toHaveBeenCalled();
  });

  it("leaves a paired computer's tab to that computer", () => {
    startComposerDraft("hk-3", "over there");
    tellPhoneOfDraft("peer-0a1b2c3d-pty-3", "hk-3");
    expect(push).not.toHaveBeenCalled();
  });
});
