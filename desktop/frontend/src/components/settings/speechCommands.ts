import { SpeechModels, SpeechSample, SpeechVoices } from "../../../bridge/commands";
import type { SpeechModel, SpeechVoice } from "../../speech";
import type { MachineRun } from "./machineCommands";

// What Settings asks of a machine's cloud voices (speech/commands.rs): the
// models, a model's voices, and a few seconds of one, spoken with that
// machine's keys.
export interface SpeechCommands {
  models: () => Promise<SpeechModel[]>;
  voices: (model: string) => Promise<SpeechVoice[]>;
  // A data: URL to play, or "" where there's nothing to hear (the demo).
  sample: (model: string, voice: string) => Promise<string>;
}

function list<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export const LOCAL_SPEECH: SpeechCommands = {
  models: () => SpeechModels().then(list<SpeechModel>),
  voices: (model) => SpeechVoices(model).then(list<SpeechVoice>),
  sample: (model, voice) => SpeechSample(model, voice).then(text),
};

export function peerSpeech(run: MachineRun): SpeechCommands {
  return {
    models: () => run("speech_models").then(list<SpeechModel>),
    voices: (model) => run("speech_voices", { model }).then(list<SpeechVoice>),
    sample: (model, voice) => run("speech_sample", { model, voice }).then(text),
  };
}
