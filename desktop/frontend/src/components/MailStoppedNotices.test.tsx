// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { MailStoppedNotice } from "../mailStopped";
import type { ToastOptions } from "../notifications/types";

type Shown = ToastOptions & { title: string };

const mocks = vi.hoisted(() => ({
  notices: [] as MailStoppedNotice[],
  changed: () => {},
  close: vi.fn((_id: string, _slug: string | null) => Promise.resolve()),
  allowed: true,
  toasts: [] as Shown[],
}));

vi.mock("../../bridge/commands", () => ({
  MailStopped: vi.fn(() => Promise.resolve(mocks.notices)),
  MailStoppedClose: mocks.close,
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (_event: string, changed: () => void) => {
    mocks.changed = changed;
    return () => {};
  },
}));
vi.mock("../store/app", async () => {
  const { create } = await import("zustand");
  return {
    useAppStore: create(() => ({ openMachineSettings: vi.fn(), openSettingsTab: vi.fn(), setSettingsTab: vi.fn() })),
  };
});
vi.mock("../notifications/channels", () => ({ allowsChannel: () => mocks.allowed }));
vi.mock("../notifications/toast", () => ({
  toast: {
    error: (title: string, options: ToastOptions) => {
      mocks.toasts = [...mocks.toasts.filter((t) => t.id !== options.id), { ...options, title }];
    },
    dismiss: (id: string) => {
      const gone = mocks.toasts.find((t) => t.id === id);
      mocks.toasts = mocks.toasts.filter((t) => t !== gone);
      gone?.onClose?.();
    },
  },
}));

import { toast } from "../notifications/toast";
import { useAppStore } from "../store/app";
import { MailStoppedNotices } from "./MailStoppedNotices";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const notice = (over: Partial<MailStoppedNotice> = {}): MailStoppedNotice => ({
  id: "s",
  title: "Support stopped listening for mail",
  text: "Gmail no longer accepts its app password.",
  slug: null,
  ...over,
});

let root: Root;
const mount = () => act(async () => root.render(<MailStoppedNotices />));
const change = (notices: MailStoppedNotice[]) =>
  act(async () => {
    mocks.notices = notices;
    mocks.changed();
  });

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(mocks, { notices: [], allowed: true, toasts: [] });
  root = createRoot(document.createElement("div"));
});

afterEach(() => act(async () => root.unmount()));

it("goes by itself once the account listens again, which isn't the person closing it", async () => {
  mocks.notices = [notice()];
  await mount();
  expect(mocks.toasts.map((t) => t.title)).toEqual(["Support stopped listening for mail"]);
  await change([]);
  expect(mocks.toasts).toEqual([]);
  expect(mocks.close).not.toHaveBeenCalled();
});

it("closes the notice where it came from, and opens that computer's Mail accounts", async () => {
  await mount();
  await change([notice(), notice({ slug: "studio", title: "Support on studio stopped listening for mail" })]);
  expect(mocks.toasts).toHaveLength(2);
  mocks.toasts[1].action!.onClick();
  expect(useAppStore.getState().openMachineSettings).toHaveBeenCalledWith("studio");
  expect(useAppStore.getState().setSettingsTab).toHaveBeenCalledWith("mail");
  toast.dismiss(mocks.toasts[1].id);
  expect(mocks.close).toHaveBeenCalledExactlyOnceWith("s", "studio");
});

it("closes nothing when automations' news is off in the app", async () => {
  mocks.allowed = false;
  mocks.notices = [notice()];
  await mount();
  expect(mocks.toasts).toEqual([]);
  expect(mocks.close).not.toHaveBeenCalled();
});
