import { beforeEach, expect, it, vi } from "vitest";
import { plainText } from "./notifications/toastText";
import type { ToastOptions } from "./notifications/types";
import { translatePeerEventPayload } from "./peer/router";

const shown = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("./notifications/toast", () => ({ toast: shown }));

import { showSendToFailed, type SendToFailed } from "./sendToFailed";

const failed: SendToFailed = {
  destination: "Telegram",
  title: "Morning triage in saas-app is done.",
  reason: "Your bot was removed from this group. Add it back, or send to another chat.",
  error: "Telegram said: Forbidden: bot was kicked from the supergroup chat",
  jobId: "triage",
  project: "saas-app",
};
const machine = () => "studio";
const last = () => shown.error.mock.lastCall as [string, ToastOptions];

beforeEach(() => vi.clearAllMocks());

it("says what happened and the way out, and copies the service's own words", () => {
  const open = vi.fn();
  showSendToFailed(failed, machine, open);
  const [title, options] = last();
  expect(title).toBe("Couldn't send to Telegram");
  expect(plainText(options.description)).toBe(`${failed.title}\n${failed.reason}`);
  expect(options.copy).toBe(failed.error);
  options.action!.onClick();
  expect(open).toHaveBeenCalledWith("triage", "saas-app");
});

it("names the connected computer it happened on, standalone automations too", () => {
  const open = vi.fn();
  const theirs = translatePeerEventPayload("send-to-failed", "abcd1234", { ...failed, project: "" });
  showSendToFailed(theirs as SendToFailed, machine, open);
  const [title, options] = last();
  expect(title).toBe("Couldn't send to Telegram from studio");
  options.action!.onClick();
  expect(open).toHaveBeenCalledWith("triage", null);
});

it("has no button where there is no automation to open", () => {
  showSendToFailed({ destination: "Telegram", title: "Answering questions in Telegram stopped.", error: "Gone." }, machine, vi.fn());
  expect(last()[1].action).toBeUndefined();
  expect(plainText(last()[1].description)).toContain("Gone.");
  showSendToFailed(failed, machine);
  expect(last()[1].action).toBeUndefined();
});
