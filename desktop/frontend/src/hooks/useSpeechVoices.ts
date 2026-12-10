import { useEffect, useState } from "react";
import type { SpeechCommands } from "../components/settings/speechCommands";
import type { SpeechKeyId, SpeechModel, SpeechVoice } from "../speech";

export interface SpeechVoicesState {
  // Null while they're being asked for, or when they can't be.
  voices: SpeechVoice[] | null;
  error: string | null;
}

const listed = new WeakMap<SpeechCommands, Map<string, SpeechVoice[]>>();

// `model`'s voices: its own list, or Google Cloud's asked of Google with the
// machine's key, which waits until one is saved and asks again after
// `keySaved` turns true.
export function useSpeechVoices(
  commands: SpeechCommands,
  model: SpeechModel | null,
  keySaved: boolean | null,
): SpeechVoicesState {
  const own = model && model.voices.length > 0 ? model.voices : null;
  const kept = model && !own ? listed.get(commands)?.get(model.id) : undefined;
  const [state, setState] = useState<SpeechVoicesState>({ voices: kept ?? null, error: null });

  useEffect(() => {
    if (!model || own) return;
    const known = listed.get(commands)?.get(model.id);
    if (known) {
      setState({ voices: known, error: null });
      return;
    }
    if (keySaved !== true) {
      setState({ voices: null, error: null });
      return;
    }
    let live = true;
    setState({ voices: null, error: null });
    commands.voices(model.id).then(
      (voices) => {
        if (!listed.has(commands)) listed.set(commands, new Map());
        listed.get(commands)!.set(model.id, voices);
        if (live) setState({ voices, error: null });
      },
      (err: unknown) => live && setState({ voices: null, error: String(err) }),
    );
    return () => {
      live = false;
    };
  }, [commands, model, own, keySaved]);

  return own ? { voices: own, error: null } : state;
}

// Only Google Cloud's voices are asked for with a key, so only that key
// changing asks for them again.
export function forgetSpeechVoices(commands: SpeechCommands, key: SpeechKeyId): void {
  if (key === "google-cloud") listed.delete(commands);
}
