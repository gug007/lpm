import { useEffect, useState } from "react";
import type { SpeechVoice } from "../../speech";
import type { MachineCommands } from "./machineCommands";

/** Phonon's voices on a machine: null until it says, none where lpm is from
 *  before Phonon. */
export function usePhononVoices(commands: MachineCommands): SpeechVoice[] | null {
  const [found, setFound] = useState<{ on: MachineCommands; voices: SpeechVoice[] } | null>(null);
  useEffect(() => {
    let live = true;
    const put = (voices: SpeechVoice[]) => live && setFound({ on: commands, voices });
    commands.speech.voices("phonon").then(put, () => put([]));
    return () => {
      live = false;
    };
  }, [commands]);
  return found?.on === commands ? found.voices : null;
}
