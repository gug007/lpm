import { create } from "zustand";
import { toast } from "../notifications/toast";
import { EventsOnReady } from "../../bridge/runtime";
import {
  SetClipboardText,
  VoiceToTextCancel,
  VoiceToTextStart,
  VoiceToTextStop,
  VoiceToTextToggle,
} from "../../bridge/commands";
import { LONG_TAKE_MS } from "../dictation/discard";
import { insertIntoComposerTab } from "../dictation/composerTab";
import { DICTATION_DELIVERED, DICTATION_SEND, insertDictation, type DictationTarget } from "../dictation/insert";
import { watchForSound } from "../dictation/sound";
import type { TalkProjectOption } from "../talk/plan";

// lpm's own recorder over VoiceToText's app API. VoiceToText records and
// transcribes; the events it sends (relayed as `voice-to-text`) drive this
// store, and the transcript goes into the field that had focus at the start.

export type DictationPhase =
  | "idle"
  | "connecting"
  | "preparing"
  | "recording"
  | "transcribing"
  | "error";

// What a take is likely to hear: the projects, whose names, agent tabs,
// actions and services VoiceToText hints to the model. `here` is the project
// the field belongs to, whose names and branch go ahead of the others'.
export interface DictationHint {
  projects: TalkProjectOption[];
  here?: string;
}

export interface DictationError {
  code: string;
  message: string;
  // VoiceToText keeps the recording in its History.
  kept?: boolean;
}

export const MICROPHONE_DENIED = "microphone_denied";

// These notices wait for something to be done, so they don't leave by themselves.
export const staysUp = (error: DictationError) => error.kept === true || error.code === MICROPHONE_DENIED;

interface DictationState {
  phase: DictationPhase;
  modelName: string | null;
  // A live model streams words while recording (`partial`).
  live: boolean;
  // How far the model's download or load has got, 0…1, when VoiceToText knows.
  progress: number | null;
  startedAt: number | null;
  partial: string;
  error: DictationError | null;
  target: DictationTarget | null;
  hint: DictationHint | undefined;
  // Nothing at all has come from the microphone since the take began.
  silent: boolean;
  // The prompt goes out as soon as the words are in it.
  sendAfter: boolean;
  // How long the take was when Esc or the X asked whether to throw it away;
  // null while nothing is asked.
  discardAsked: number | null;
  start: (target: DictationTarget | null, hint?: DictationHint) => Promise<void>;
  // The same take again, into the same field.
  retry: () => void;
  // `send`: and send the prompt once the words are in, also asked for while
  // they're being written down.
  stop: (send?: boolean) => void;
  cancel: () => void;
  // Esc or the X: a long take is thrown away only when asked for twice.
  discard: () => void;
  // Goes on with the take instead.
  keep: () => void;
  dismiss: () => void;
}

interface VoiceEvent {
  event: string;
  state?: string;
  model?: { name?: string; live?: boolean };
  progress?: number;
  level?: number;
  text?: string;
  code?: string;
  message?: string;
  savedToHistory?: boolean;
}

const RESTING = {
  phase: "idle" as DictationPhase,
  modelName: null,
  live: false,
  progress: null,
  startedAt: null,
  partial: "",
  error: null,
  target: null,
  hint: undefined,
  silent: false,
  sendAfter: false,
  discardAsked: null,
};

const ERROR_VISIBLE_MS = 7000;

// Read by the waveform every frame, so it lives outside React state.
let level = 0;
export const dictationLevel = () => level;

let starting = false;
let dismissTimer: ReturnType<typeof setTimeout> | undefined;
let listening: Promise<unknown> | null = null;

export const ACTIVE_PHASES: ReadonlySet<DictationPhase> = new Set([
  "connecting",
  "preparing",
  "recording",
  "transcribing",
]);

export const useDictationStore = create<DictationState>()((set, get) => {
  const sound = watchForSound((silent) => set({ silent }));

  const reset = () => {
    clearTimeout(dismissTimer);
    sound.stop();
    level = 0;
    set(RESTING);
  };

  const fail = (code: string, message: string, kept = false) => {
    clearTimeout(dismissTimer);
    sound.stop();
    level = 0;
    const error: DictationError = { code, message, kept };
    set({ phase: "error", error, partial: "", silent: false, sendAfter: false, discardAsked: null });
    if (staysUp(error)) return;
    dismissTimer = setTimeout(() => {
      if (get().phase === "error") reset();
    }, ERROR_VISIBLE_MS);
  };

  const enterRecording = (model: VoiceEvent["model"]) => {
    const { phase, startedAt } = get();
    if (phase !== "connecting" && phase !== "preparing" && phase !== "recording") return;
    if (phase !== "recording") sound.start();
    set({
      phase: "recording",
      startedAt: startedAt ?? Date.now(),
      modelName: model?.name ?? get().modelName,
      live: model?.live ?? get().live,
      progress: null,
    });
  };

  const deliver = (text: string) => {
    const { target, sendAfter } = get();
    if (!text && sendAfter) return fail("no_speech", "No speech detected.");
    reset();
    if (!text) return;
    if (insertDictation(target, text)) {
      target?.element.dispatchEvent(new Event(DICTATION_DELIVERED));
      if (sendAfter) target?.element.dispatchEvent(new Event(DICTATION_SEND));
      return;
    }
    const tab = target && insertIntoComposerTab(target.element, text);
    if (tab) {
      toast.success(`Added to ${tab}`);
      return;
    }
    SetClipboardText(text).then(
      () => toast.success("Transcript copied to the clipboard"),
      (err: unknown) => toast.error(`Could not copy the transcript: ${err}`),
    );
  };

  const endRecording = () => {
    sound.stop();
    level = 0;
    set({ phase: "transcribing", silent: false });
  };

  const onState = (e: VoiceEvent) => {
    const { phase } = get();
    switch (e.state) {
      case "preparing":
        if (phase === "connecting" || phase === "preparing") {
          set({
            phase: "preparing",
            modelName: e.model?.name ?? null,
            live: e.model?.live ?? false,
            progress: e.progress ?? null,
          });
        }
        return;
      case "recording":
        enterRecording(e.model);
        return;
      case "transcribing":
        if (phase === "recording") endRecording();
        return;
      case "idle":
        // While connecting, an idle can only be the echo of a session cancelled
        // just before this one; a real failure arrives first as an `error`.
        if (phase !== "connecting" && phase !== "error") reset();
        return;
    }
  };

  const onEvent = (e: VoiceEvent) => {
    const { phase } = get();
    // Another window's session, or one this window already let go of.
    if (phase === "idle") return;
    switch (e.event) {
      case "level":
        if (phase !== "recording") return;
        level = e.level ?? 0;
        if (level > 0) sound.heard();
        return;
      case "state":
        onState(e);
        return;
      case "started":
        enterRecording(e.model);
        return;
      case "partial":
        if (phase === "recording" || phase === "transcribing") set({ partial: e.text ?? "" });
        return;
      case "transcript":
        deliver(e.text ?? "");
        return;
      case "error":
        if (phase !== "error") fail(e.code ?? "failed", e.message ?? "Dictation failed.", e.savedToHistory);
        return;
      case "disconnected":
        if (phase !== "connecting" && phase !== "error") {
          fail("disconnected", "VoiceToText quit before the transcript was ready.");
        }
        return;
    }
  };

  const ensureListening = () => {
    listening ??= EventsOnReady("voice-to-text", onEvent).catch((err: unknown) => {
      listening = null;
      throw err;
    });
    return listening;
  };

  return {
    ...RESTING,

    start: async (target, hint) => {
      const { phase } = get();
      if (starting || (phase !== "idle" && phase !== "error")) return;
      starting = true;
      reset();
      set({ phase: "connecting", target, hint });
      try {
        await ensureListening();
        const mode = await VoiceToTextStart(hint?.projects, hint?.here);
        if (get().phase === "idle") {
          // Cancelled while VoiceToText was starting up: the start went out
          // regardless, so take it back.
          if (mode === "api") void VoiceToTextCancel();
          return;
        }
        if (mode === "legacy") {
          // A VoiceToText from before the app API: its own recorder takes over
          // and pastes into the field that still has focus.
          reset();
          await VoiceToTextToggle();
        }
      } catch (err) {
        if (get().phase === "connecting") fail("unavailable", String(err));
      } finally {
        starting = false;
      }
    },

    retry: () => {
      const { target, hint, start } = get();
      void start(target, hint);
    },

    stop: (send = false) => {
      const { phase } = get();
      if (send && (phase === "recording" || phase === "transcribing")) set({ sendAfter: true });
      if (phase !== "recording") return;
      endRecording();
      VoiceToTextStop().catch((err: unknown) => fail("failed", String(err)));
    },

    cancel: () => {
      const { phase } = get();
      if (phase === "error") return reset();
      if (!ACTIVE_PHASES.has(phase)) return;
      // A start still on its way is taken back by `start` once it lands.
      if (phase !== "connecting" || !starting) void VoiceToTextCancel();
      reset();
    },

    discard: () => {
      const { phase, startedAt, discardAsked, cancel } = get();
      const length = startedAt ? Date.now() - startedAt : 0;
      const running = phase === "recording" || phase === "transcribing";
      if (running && length > LONG_TAKE_MS && discardAsked === null) set({ discardAsked: length });
      else cancel();
    },

    keep: () => set({ discardAsked: null }),

    dismiss: reset,
  };
});
