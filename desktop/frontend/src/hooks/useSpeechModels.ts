import { useEffect, useState } from "react";
import type { SpeechCommands } from "../components/settings/speechCommands";
import type { SpeechModel } from "../speech";

// Asked once per machine: the list only changes with an lpm update.
const asked = new WeakMap<SpeechCommands, Promise<SpeechModel[]>>();

export function speechModels(commands: SpeechCommands): Promise<SpeechModel[]> {
  let pending = asked.get(commands);
  if (!pending) {
    pending = commands.models();
    asked.set(commands, pending);
    pending.catch(() => asked.delete(commands));
  }
  return pending;
}

// The cloud voices' models on `commands`' machine; null until they're known,
// empty where there are none (an lpm from before them).
export function useSpeechModels(commands: SpeechCommands): SpeechModel[] | null {
  const [models, setModels] = useState<SpeechModel[] | null>(null);
  useEffect(() => {
    let live = true;
    speechModels(commands).then(
      (list) => live && setModels(list),
      () => live && setModels([]),
    );
    return () => {
      live = false;
    };
  }, [commands]);
  return models;
}
