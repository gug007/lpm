import { EventsOn } from "../../bridge/runtime";
import { installKokoro, useKokoroEngines, type KokoroProgress } from "../components/settings/kokoroEngine";
import { LOCAL_COMMANDS } from "../components/settings/machineCommands";
import { costLabel } from "../generate";
import { MACHINE } from "../machineWords";
import { toast } from "../notifications/toast";
import type { SpeechModel, SpeechProvider } from "../speech";
import { saveSettings } from "../store/settings";
import { useTTSStore } from "../store/tts";
import { closeVoiceOffer, useVoiceOffer } from "../store/voiceOffer";
import { KOKORO_DOWNLOAD } from "./kokoroSize";

export const OFFER_TITLE = "Reading aloud needs a voice";
export const OFFER_DETAIL = `Free, on ${MACHINE.thisMachine}, one ${KOKORO_DOWNLOAD} download`;
const INSTALL = "Install and read";

const kokoro = () => useKokoroEngines.getState().status.get(LOCAL_COMMANDS);

function readPending(): void {
  const { pending } = useVoiceOffer.getState();
  closeVoiceOffer();
  if (pending) void useTTSStore.getState().read(pending.spoken, pending.source, pending.origin, pending.from);
}

// A page without a place for the offer, such as the board, gets it as a toast.
function offered(): void {
  if (kokoro() === "installing") useVoiceOffer.setState({ wanted: true });
  if (useVoiceOffer.getState().places > 0) return;
  toast.info(OFFER_TITLE, {
    description: OFFER_DETAIL,
    action: { label: INSTALL, onClick: () => void installAndRead() },
  });
}

/** Installs Kokoro, then reads what was asked for, unless the offer was closed since. */
export async function installAndRead(): Promise<void> {
  useVoiceOffer.setState({ wanted: true });
  if (!(await installKokoro(LOCAL_COMMANDS))) {
    if (kokoro() !== "installing") useVoiceOffer.setState({ wanted: false });
  }
}

/** Switches Read aloud to a cloud voice whose key is saved, and reads with it. */
export async function readWithCloud(engine: SpeechProvider): Promise<void> {
  try {
    await saveSettings({ ttsEngine: engine });
    readPending();
  } catch (err) {
    toast.error("Couldn't switch the voice", { description: String(err) });
  }
}

// How much of a reply a minute of speech gets through, about.
const CHARS_PER_MINUTE = 900;

/** About what a cloud model costs to read `chars` characters: "under 1¢", "about 3¢". */
export function readingCost(model: Pick<SpeechModel, "centsPerMinute">, chars: number): string {
  return costLabel((chars / CHARS_PER_MINUTE) * model.centsPerMinute);
}

/** Follows an install's progress, and reads what waits for it once it's done. */
export function initVoiceOffer(): void {
  useVoiceOffer.subscribe((s, prev) => {
    if (s.pending && s.pending !== prev.pending) offered();
  });
  EventsOn("kokoro-install", (progress: KokoroProgress) => useKokoroEngines.setState({ progress }));
  useKokoroEngines.subscribe((s, prev) => {
    const now = s.status.get(LOCAL_COMMANDS);
    if (now === "installed" && prev.status.get(LOCAL_COMMANDS) !== now && useVoiceOffer.getState().wanted) readPending();
  });
}
