import { useCallback, useEffect, useState } from "react";
import type { GenerateCommands } from "../components/settings/generateCommands";
import { generateKeysOf, type GenerateKeys } from "../generate";

// Which keys a machine has saved (never the keys), asked again after one is
// saved or removed. Null until known.
export function useSpeechKeys(commands: GenerateCommands): { keys: GenerateKeys | null; reload: () => void } {
  const [keys, setKeys] = useState<GenerateKeys | null>(null);
  const reload = useCallback(() => {
    commands
      .keys()
      .then(setKeys)
      .catch(() => setKeys(generateKeysOf(null)));
  }, [commands]);
  useEffect(reload, [reload]);
  return { keys, reload };
}
