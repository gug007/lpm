import { useAppStore } from "../store/app";
import { useTTSStore } from "../store/tts";
import { showHeardWord } from "./heardWord";

// Back to the chat tab a reading came from. A chat drawn again on coming back
// follows the reading on its own; one already on screen is brought back to the
// word being heard.
export function goToReading(): void {
  const origin = useTTSStore.getState().origin;
  if (!origin) return;
  useAppStore.getState().focusProjectTerminal(origin.projectName, origin.terminalId);
  showHeardWord();
}
