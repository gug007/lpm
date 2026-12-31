// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const commands = vi.hoisted(() => ({
  VoiceToTextStart: vi.fn(),
  VoiceToTextStop: vi.fn(),
  VoiceToTextCancel: vi.fn(),
  VoiceToTextToggle: vi.fn(),
  SetClipboardText: vi.fn(),
}));
const listeners = vi.hoisted(() => [] as ((payload: unknown) => void)[]);

vi.mock("../../bridge/commands", () => commands);
vi.mock("../../bridge/runtime", () => ({
  EventsOnReady: async (_name: string, cb: (payload: unknown) => void) => {
    listeners.push(cb);
    return () => {};
  },
}));
vi.mock("../notifications/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { dictationLevel, useDictationStore } from "./dictation";
import { noteComposerField } from "../dictation/composerTab";
import { DICTATION_DELIVERED, DICTATION_SEND, captureDictationTarget } from "../dictation/insert";
import { createInputTab, loadComposerDraft, saveComposerDraft } from "./composerDrafts";
import { useTerminalTargets } from "./terminalTargets";

const emit = (payload: Record<string, unknown>) => listeners.forEach((cb) => cb(payload));
const store = () => useDictationStore.getState();
const model = { id: "parakeet-tdt-v3", name: "Parakeet TDT v3", live: false, local: true };

function field(value = "") {
  const area = document.createElement("textarea");
  area.value = value;
  document.body.append(area);
  area.focus();
  area.setSelectionRange(value.length, value.length);
  return area;
}

async function recordInto(area: HTMLTextAreaElement | null) {
  await store().start(area ? captureDictationTarget(area) : null);
  emit({ event: "state", state: "preparing", model });
  emit({ event: "state", state: "recording", model });
}

beforeEach(() => {
  for (const fn of Object.values(commands)) fn.mockReset();
  commands.VoiceToTextStart.mockResolvedValue("api");
  commands.VoiceToTextStop.mockResolvedValue(undefined);
  commands.VoiceToTextCancel.mockResolvedValue(undefined);
  commands.SetClipboardText.mockResolvedValue(undefined);
  document.execCommand = () => false;
  document.body.innerHTML = "";
  store().dismiss();
});

describe("dictation store", () => {
  it("follows VoiceToText from preparing through recording", async () => {
    await store().start(null);
    expect(store().phase).toBe("connecting");
    emit({ event: "state", state: "preparing", model, progress: 0.4 });
    expect(store()).toMatchObject({ phase: "preparing", modelName: "Parakeet TDT v3", progress: 0.4 });
    emit({ event: "state", state: "recording", model });
    expect(store().phase).toBe("recording");
    expect(store().startedAt).not.toBeNull();
    emit({ event: "level", level: 0.6 });
    expect(dictationLevel()).toBe(0.6);
  });

  it("asks VoiceToText to listen for a Talk take's projects, and for nothing otherwise", async () => {
    const projects = [{ name: "glimpse2", label: "glimpse2", parent: "", services: ["api"], actions: [] }];
    await store().start(null, { projects });
    expect(commands.VoiceToTextStart).toHaveBeenLastCalledWith(projects, undefined);
    store().cancel();
    await store().start(null, { projects, here: "glimpse2" });
    expect(commands.VoiceToTextStart).toHaveBeenLastCalledWith(projects, "glimpse2");
    store().cancel();
    await store().start(null);
    expect(commands.VoiceToTextStart).toHaveBeenLastCalledWith(undefined, undefined);
  });

  it("inserts the transcript into the field that had focus, and tells it", async () => {
    const area = field("Please");
    const told = vi.fn(() => area.value);
    area.addEventListener(DICTATION_DELIVERED, told);
    await recordInto(area);
    store().stop();
    expect(commands.VoiceToTextStop).toHaveBeenCalledOnce();
    expect(store().phase).toBe("transcribing");
    emit({ event: "state", state: "transcribing" });
    emit({ event: "transcript", text: "run the tests." });
    expect(area.value).toBe("Please run the tests.");
    expect(told).toHaveReturnedWith("Please run the tests.");
    expect(store().phase).toBe("idle");
    emit({ event: "state", state: "idle" });
    expect(store().phase).toBe("idle");
  });

  describe("stopped to send", () => {
    const sending = async () => {
      const area = field("Please");
      const sent = vi.fn(() => area.value);
      area.addEventListener(DICTATION_SEND, sent);
      await recordInto(area);
      return sent;
    };

    it("asks the field to send once the words are in it", async () => {
      const sent = await sending();
      store().stop(true);
      expect(commands.VoiceToTextStop).toHaveBeenCalledOnce();
      expect(sent).not.toHaveBeenCalled();
      emit({ event: "transcript", text: "run the tests." });
      expect(sent).toHaveReturnedWith("Please run the tests.");
      expect(store()).toMatchObject({ phase: "idle", sendAfter: false });
    });

    it("can be asked for while the words are being written down", async () => {
      const sent = await sending();
      store().stop();
      store().stop(true);
      expect(commands.VoiceToTextStop).toHaveBeenCalledOnce();
      emit({ event: "transcript", text: "run the tests." });
      expect(sent).toHaveBeenCalledOnce();
    });

    it("sends nothing after a plain stop, a failure or silence, and says why", async () => {
      const sent = await sending();
      store().stop();
      emit({ event: "transcript", text: "run" });
      await recordInto(field("Please"));
      store().stop(true);
      emit({ event: "error", code: "transcription_failed", message: "You're offline." });
      expect(store()).toMatchObject({ phase: "error", sendAfter: false });
      const silent = await sending();
      store().stop(true);
      emit({ event: "transcript", text: "" });
      expect(store().error?.code).toBe("no_speech");
      expect(sent).not.toHaveBeenCalled();
      expect(silent).not.toHaveBeenCalled();
    });
  });

  describe("a microphone that gives nothing", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      return () => vi.useRealTimers();
    });

    it("is called silent after four seconds, until its first sound", async () => {
      await recordInto(field());
      vi.advanceTimersByTime(3900);
      emit({ event: "level", level: 0 });
      expect(store().silent).toBe(false);
      vi.advanceTimersByTime(100);
      expect(store()).toMatchObject({ silent: true, phase: "recording" });
      emit({ event: "level", level: 0 });
      expect(store().silent).toBe(true);
      emit({ event: "level", level: 0.2 });
      expect(store()).toMatchObject({ silent: false, phase: "recording" });
      vi.advanceTimersByTime(20_000);
      expect(store().silent).toBe(false);
    });

    it("says nothing about a take that already ended", async () => {
      await recordInto(field());
      store().stop();
      vi.advanceTimersByTime(5000);
      expect(store()).toMatchObject({ silent: false, phase: "transcribing" });
    });
  });

  describe("a notice", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      return () => vi.useRealTimers();
    });

    it("leaves by itself, unless it waits for something to be done", async () => {
      await recordInto(field());
      emit({ event: "error", code: "transcription_failed", message: "You're offline." });
      vi.advanceTimersByTime(7000);
      expect(store().phase).toBe("idle");

      await recordInto(field());
      emit({ event: "error", code: "transcription_failed", message: "You're offline.", savedToHistory: true });
      expect(store().error?.kept).toBe(true);
      vi.advanceTimersByTime(60_000);
      expect(store().phase).toBe("error");
      store().dismiss();

      await store().start(null);
      emit({ event: "error", code: "microphone_denied", message: "No access." });
      vi.advanceTimersByTime(60_000);
      expect(store().phase).toBe("error");
    });

    it("is retried into the same field, listening for the same names", async () => {
      const area = field();
      const target = captureDictationTarget(area);
      await store().start(target, { projects: [], here: "web" });
      emit({ event: "error", code: "microphone_denied", message: "No access." });
      store().retry();
      await vi.advanceTimersByTimeAsync(0);
      expect(store()).toMatchObject({ phase: "connecting", target });
      expect(commands.VoiceToTextStart).toHaveBeenLastCalledWith([], "web");
    });
  });

  it("copies the transcript when there is no field to put it in", async () => {
    await recordInto(null);
    store().stop();
    emit({ event: "transcript", text: "Hello there." });
    expect(commands.SetClipboardText).toHaveBeenCalledWith("Hello there.");
  });

  it("shows an error, and the idle after it doesn't clear it", async () => {
    await recordInto(field());
    store().stop();
    emit({ event: "error", code: "no_speech", message: "No speech detected." });
    emit({ event: "state", state: "idle" });
    expect(store()).toMatchObject({ phase: "error", error: { code: "no_speech" } });
    store().cancel();
    expect(store().phase).toBe("idle");
  });

  it("cancels, and ignores what the cancelled session still sends", async () => {
    await recordInto(field());
    store().cancel();
    expect(commands.VoiceToTextCancel).toHaveBeenCalledOnce();
    expect(store().phase).toBe("idle");
    emit({ event: "transcript", text: "late words" });
    emit({ event: "state", state: "idle" });
    expect(store().phase).toBe("idle");
  });

  it("a cancelled session's idle doesn't end the next one", async () => {
    await recordInto(field());
    store().cancel();
    await store().start(null);
    emit({ event: "state", state: "idle" });
    expect(store().phase).toBe("connecting");
    emit({ event: "state", state: "preparing", model });
    emit({ event: "state", state: "recording", model });
    expect(store().phase).toBe("recording");
  });

  it("takes back a start the user cancelled while VoiceToText launched", async () => {
    let resolve!: (mode: string) => void;
    commands.VoiceToTextStart.mockReturnValue(new Promise((r) => (resolve = r)));
    const starting = store().start(null);
    await Promise.resolve();
    store().cancel();
    expect(commands.VoiceToTextCancel).not.toHaveBeenCalled();
    resolve("api");
    await starting;
    expect(commands.VoiceToTextCancel).toHaveBeenCalledOnce();
    expect(store().phase).toBe("idle");
  });

  it("falls back to VoiceToText's own recorder for a copy without the API", async () => {
    commands.VoiceToTextStart.mockResolvedValue("legacy");
    await store().start(null);
    expect(commands.VoiceToTextToggle).toHaveBeenCalledOnce();
    expect(store().phase).toBe("idle");
  });

  it("reports a start VoiceToText refused", async () => {
    await store().start(null);
    emit({ event: "error", code: "busy", message: "VoiceToText is already recording." });
    expect(store()).toMatchObject({ phase: "error", error: { code: "busy" } });
  });

  it("reports VoiceToText quitting mid-recording", async () => {
    await recordInto(field());
    emit({ event: "disconnected" });
    expect(store()).toMatchObject({ phase: "error", error: { code: "disconnected" } });
  });

  it("ignores events when this window isn't dictating", () => {
    emit({ event: "state", state: "recording", model });
    emit({ event: "transcript", text: "someone else's" });
    expect(store().phase).toBe("idle");
  });

  describe("stopped from another tab", () => {
    const takeFrom = async () => {
      const area = field();
      noteComposerField(area, "pty-1");
      const tab = { ...createInputTab(), text: "Before we ship," };
      saveComposerDraft("pty-1", { tabs: [tab], activeTabId: tab.id, history: [] });
      await recordInto(area);
      area.remove();
      store().stop();
      emit({ event: "transcript", text: "add a retry" });
    };

    it("adds the words to the prompt of the tab they were spoken into", async () => {
      useTerminalTargets.getState().setProjectTargets("web", [
        { id: "pty-1", label: "Claude", emoji: "", historyKey: "key-1" },
      ]);
      await takeFrom();
      expect(loadComposerDraft("pty-1")?.tabs[0].text).toBe("Before we ship, add a retry");
      expect(commands.SetClipboardText).not.toHaveBeenCalled();
    });

    it("keeps them on the clipboard once that tab is closed", async () => {
      useTerminalTargets.getState().clearProject("web");
      await takeFrom();
      expect(loadComposerDraft("pty-1")?.tabs[0].text).toBe("Before we ship,");
      expect(commands.SetClipboardText).toHaveBeenCalledWith("add a retry");
    });
  });
});
