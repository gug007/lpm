import { useEffect } from "react";
import { Minus, Plus, Settings } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import type { GenerateKeys } from "../../generate";
import { useSpeechKeys } from "../../hooks/useSpeechKeys";
import { useSpeechModels } from "../../hooks/useSpeechModels";
import { toast } from "../../notifications/toast";
import type { SettingsRowId } from "../../settings-registry";
import { useAppStore } from "../../store/app";
import { saveSettings, useSettingsStore } from "../../store/settings";
import { useTTSStore, type ReadingOrigin } from "../../store/tts";
import { engineOf, readAloudEngines, type ReadAloudEngine, type ReadAloudSettings } from "../../tts/readAloudEngines";
import { stepSpeed } from "../../tts/speeds";
import { checkKokoro, useKokoroEngines } from "../settings/kokoroEngine";
import { LOCAL_COMMANDS } from "../settings/machineCommands";
import { revealSettingsRow } from "../settings/revealSettingsRow";
import { ReadAloudEngineRow } from "./ReadAloudEngineRow";
import { ReadNewRepliesRow } from "./ReadNewRepliesRow";

const ICON_BUTTON =
  "flex h-[26px] w-[26px] items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-[var(--text-secondary)]";

// The last keys this computer said it has, so a card opened again shows them at
// once instead of the engines first looking ready.
let knownKeys: GenerateKeys | null = null;

const settingsOf = (s: ReadAloudSettings & { ttsSpeed?: number }) => ({
  ttsEngine: s.ttsEngine,
  ttsVoice: s.ttsVoice,
  ttsOpenAiModel: s.ttsOpenAiModel,
  ttsOpenAiVoice: s.ttsOpenAiVoice,
  ttsGoogleModel: s.ttsGoogleModel,
  ttsGoogleVoice: s.ttsGoogleVoice,
  speechPriceUnit: s.speechPriceUnit,
  ttsSpeed: s.ttsSpeed,
});

function openReadAloudSettings(row: SettingsRowId) {
  const { setView, setSettingsTab } = useAppStore.getState();
  setView("settings");
  setSettingsTab("tts");
  revealSettingsRow(row);
}

// What resting on a reply's Read aloud button shows: Kokoro, OpenAI and Google
// as menu rows, each with the voice it reads in and its price, one click from
// reading this reply with it, and the speed. Each engine keeps its own voice, so
// switching loses nothing; while this reply is read, another engine goes on
// from the sentence being heard. The tab's new replies can be read too, as they come. Only mounted while it shows.
export function ReadAloudCard({
  reading,
  onRead,
  origin,
}: {
  reading: boolean;
  onRead: () => void;
  /** The tab the reply is in, when it's in one. */
  origin?: () => ReadingOrigin;
}) {
  const settings = useSettingsStore(useShallow(settingsOf));
  const models = useSpeechModels(LOCAL_COMMANDS.speech);
  const { keys } = useSpeechKeys(LOCAL_COMMANDS.generate);
  const kokoro = useKokoroEngines((s) => s.status.get(LOCAL_COMMANDS));
  useEffect(() => {
    if (kokoro === undefined) void checkKokoro(LOCAL_COMMANDS);
  }, [kokoro]);
  useEffect(() => {
    if (keys) knownKeys = keys;
  }, [keys]);

  const current = engineOf(settings.ttsEngine);
  const engines = readAloudEngines(settings, models, keys ?? knownKeys, kokoro);
  const speed = settings.ttsSpeed ?? 1;
  const slower = stepSpeed(speed, -1);
  const faster = stepSpeed(speed, 1);
  const setSpeed = (next: number | null) => next !== null && useTTSStore.getState().setSpeed(next);

  const pick = async (engine: ReadAloudEngine) => {
    const switching = engine.id !== current;
    if (engine.blocked && engine.blocked.row !== "tts.kokoro") {
      if (switching) await saveSettings({ ttsEngine: engine.id });
      openReadAloudSettings(engine.blocked.row);
      return;
    }
    // Another reply being read would otherwise start again in the new voice
    // only to be replaced by this one.
    if (!reading && switching && useTTSStore.getState().status !== "idle") useTTSStore.getState().stopReading();
    if (switching) await saveSettings({ ttsEngine: engine.id });
    if (!reading) onRead();
  };

  return (
    <span className="flex w-[264px] flex-col p-1.5 text-[var(--text-primary)]">
      <span className="flex h-7 items-center justify-between pl-2 pr-0.5">
        <span className="text-[11.5px] text-[var(--text-muted)]">
          {reading ? "Reading · pick one to switch" : "Read this reply with"}
        </span>
        <button
          type="button"
          aria-label="Read aloud settings"
          onClick={() => openReadAloudSettings("tts.engine")}
          className={ICON_BUTTON}
        >
          <Settings size={13} aria-hidden />
        </button>
      </span>
      <span role="radiogroup" aria-label="Engine" className="flex flex-col">
        {engines.map((engine) => (
          <ReadAloudEngineRow
            key={engine.id}
            engine={engine}
            on={engine.id === current}
            reading={reading}
            onPick={() => void pick(engine).catch((err: unknown) => toast.error(String(err)))}
          />
        ))}
      </span>
      <span aria-hidden className="mx-1 my-1 block h-px bg-[var(--border)]" />
      <span className="flex h-[30px] items-center justify-between pl-2 pr-0.5">
        <span className="text-[11.5px] text-[var(--text-muted)]">Speed</span>
        <span role="group" aria-label="Speed" className="flex items-center gap-0.5">
          <button type="button" aria-label="Slower" disabled={slower === null} onClick={() => setSpeed(slower)} className={ICON_BUTTON}>
            <Minus size={13} aria-hidden />
          </button>
          <span aria-live="polite" className="min-w-[44px] text-center text-[12.5px] font-medium tabular-nums">
            {speed}×
          </span>
          <button type="button" aria-label="Faster" disabled={faster === null} onClick={() => setSpeed(faster)} className={ICON_BUTTON}>
            <Plus size={13} aria-hidden />
          </button>
        </span>
      </span>
      {origin && <ReadNewRepliesRow terminalId={origin().terminalId} />}
    </span>
  );
}
