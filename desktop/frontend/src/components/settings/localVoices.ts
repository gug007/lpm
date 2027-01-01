import type { LocalVoiceId } from "../../tts/readAloudEngines";
import { createVoiceEngine, type VoiceEngine } from "./voiceEngine";

export const kokoroEngine = createVoiceEngine({
  installed: (commands) => commands.kokoroInstalled(),
  install: (commands) => commands.installKokoro(),
  uninstall: (commands) => commands.uninstallKokoro(),
});

export const phononEngine = createVoiceEngine({
  installed: (commands) => commands.phononInstalled(),
  install: (commands) => commands.installPhonon(),
  uninstall: (commands) => commands.uninstallPhonon(),
});

/** The free voices, which read on the machine itself. */
export const LOCAL_VOICES: Record<LocalVoiceId, VoiceEngine> = { kokoro: kokoroEngine, phonon: phononEngine };
