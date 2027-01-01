import { EventsOn } from "../../bridge/runtime";
import { LOCAL_VOICES } from "../components/settings/localVoices";
import { LOCAL_COMMANDS } from "../components/settings/machineCommands";
import type { VoiceEngineProgress } from "../components/settings/voiceEngine";
import { costLabel } from "../generate";
import { MACHINE } from "../machineWords";
import { toast } from "../notifications/toast";
import { isCloudEngine, type SpeechModel, type SpeechProvider } from "../speech";
import { getSettings, saveSettings, useSettingsStore } from "../store/settings";
import { useTTSStore } from "../store/tts";
import { closeVoiceOffer, useVoiceOffer, type PendingReading } from "../store/voiceOffer";
import { KOKORO_DOWNLOAD } from "./kokoroSize";
import { PHONON_DOWNLOAD } from "./phonon";
import { localVoiceOf, type LocalVoiceId } from "./readAloudEngines";

// Phonon is only ever picked by choice, often with Kokoro already there.
const TITLE: Record<LocalVoiceId, string> = {
  kokoro: "Reading aloud needs a voice",
  phonon: "Phonon isn't installed yet",
};
export const offerTitle = (voice: LocalVoiceId) => TITLE[voice];
const DOWNLOAD: Record<LocalVoiceId, string> = { kokoro: KOKORO_DOWNLOAD, phonon: PHONON_DOWNLOAD };
export const offerDetail = (voice: LocalVoiceId) => `Free, on ${MACHINE.thisMachine}, one ${DOWNLOAD[voice]} download`;
const INSTALL = "Install and read";

const wantedVoice = () => localVoiceOf(getSettings().ttsEngine);
const statusOf = (voice: LocalVoiceId) => LOCAL_VOICES[voice].useEngine.getState().status.get(LOCAL_COMMANDS);

function read(pending: PendingReading | null): void {
  closeVoiceOffer();
  if (pending) void useTTSStore.getState().read(pending.spoken, pending.source, pending.origin, pending.from);
}

// The offer has nothing left to offer once the voice picked is there, or a
// cloud one is picked instead.
function settle(): void {
  const { pending, wanted } = useVoiceOffer.getState();
  if (!pending) return;
  if (isCloudEngine(getSettings().ttsEngine)) closeVoiceOffer();
  else if (statusOf(wantedVoice()) === "installed") read(wanted ? pending : null);
}

// A page without a place for the offer, such as the board, gets it as a toast.
function offered(): void {
  const voice = wantedVoice();
  if (statusOf(voice) === "installing") useVoiceOffer.setState({ wanted: true });
  if (useVoiceOffer.getState().places > 0) return;
  toast.info(offerTitle(voice), {
    description: offerDetail(voice),
    action: { label: INSTALL, onClick: () => void installAndRead() },
  });
}

/** Installs the free voice picked, then reads what was asked for, unless the offer was closed since. */
export async function installAndRead(): Promise<void> {
  const voice = wantedVoice();
  useVoiceOffer.setState({ wanted: true });
  if (!(await LOCAL_VOICES[voice].install(LOCAL_COMMANDS))) {
    if (statusOf(voice) !== "installing") useVoiceOffer.setState({ wanted: false });
  }
}

/** Switches Read aloud to a cloud voice whose key is saved, and reads with it. */
export async function readWithCloud(engine: SpeechProvider): Promise<void> {
  const { pending } = useVoiceOffer.getState();
  try {
    await saveSettings({ ttsEngine: engine });
    read(pending);
  } catch (err) {
    useVoiceOffer.setState({ pending });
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
  for (const voice of ["kokoro", "phonon"] as const) {
    const { useEngine } = LOCAL_VOICES[voice];
    EventsOn(`${voice}-install`, (progress: VoiceEngineProgress) => useEngine.setState({ progress }));
    useEngine.subscribe((s, prev) => {
      const now = s.status.get(LOCAL_COMMANDS);
      if (now !== "installed" || prev.status.get(LOCAL_COMMANDS) === now) return;
      if (voice === wantedVoice()) settle();
    });
  }
  useSettingsStore.subscribe((s, prev) => {
    if (s.ttsEngine === prev.ttsEngine || !useVoiceOffer.getState().pending) return;
    settle();
    if (useVoiceOffer.getState().pending) void LOCAL_VOICES[wantedVoice()].check(LOCAL_COMMANDS);
  });
}
