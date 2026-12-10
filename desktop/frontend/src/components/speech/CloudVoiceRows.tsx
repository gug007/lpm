import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useSpeechPricing } from "../../hooks/useSpeechPricing";
import { useSpeechVoices } from "../../hooks/useSpeechVoices";
import { useVoiceSample } from "../../hooks/useVoiceSample";
import {
  keptVoice,
  languageName,
  languageOfVoice,
  languagesOf,
  monthPrice,
  pricePer,
  shortDate,
  voiceName,
  type SpeechModel,
  type SpeechVoice,
} from "../../speech";
import type { SpeechCommands } from "../settings/speechCommands";
import { SettingsRow } from "../SettingsRow";
import { SpeechLanguagePicker } from "./SpeechLanguagePicker";
import { SpeechModelPicker } from "./SpeechModelPicker";
import { SpeechModelTable } from "./SpeechModelTable";
import { SpeechPriceSwitch } from "./SpeechPriceSwitch";
import { SpeechVoicePicker } from "./SpeechVoicePicker";
import { VoiceSampleButton } from "./VoiceSampleButton";

export interface CloudVoicePick {
  model: string;
  voice: string;
}

// Under a cloud provider: the model (with what a minute costs, in a table on a
// page with room to compare them all, else a menu), the language
// for Google Cloud's one-language voices, the voice with a sample to hear, and
// the key the model bills. A saved voice the model lacks is swapped, once its
// voices are known, for the nearest one it has.
export function CloudVoiceRows({
  commands,
  models,
  model,
  voice,
  keySaved,
  onChange,
  loadSample = commands.sample,
  keyRow,
  extraCents = 0,
  modelLabel = "Model",
  modelsAs = "menu",
  ids = {},
}: {
  commands: SpeechCommands;
  models: SpeechModel[];
  model: SpeechModel;
  voice: string | undefined;
  keySaved: boolean | null;
  onChange: (pick: CloudVoicePick) => void;
  loadSample?: (model: string, voice: string) => Promise<string>;
  keyRow?: ReactNode;
  // Added to the model's price where something else is paid for each minute,
  // like a video's word timing.
  extraCents?: number;
  modelLabel?: string;
  modelsAs?: "menu" | "table";
  ids?: { model?: string; language?: string; voice?: string };
}) {
  const { voices, error } = useSpeechVoices(commands, model, keySaved);
  const cloud = model.voices.length === 0;
  const current = voices
    ? keptVoice(model, voices, voice, voice ? languageOfVoice(voices, voice) : null)
    : (voice ?? model.defaultVoice);
  const language = cloud ? (languageOfVoice(voices, current) ?? "en-US") : null;
  const inLanguage = voices && language ? voices.filter((v) => v.language === language) : voices;
  const languages = useMemo(() => (cloud && voices ? languagesOf(voices) : []), [cloud, voices]);
  const { sample, play, stop } = useVoiceSample(() => loadSample(model.id, current));

  const change = useRef(onChange);
  change.current = onChange;
  const swapped = useRef("");
  useEffect(() => {
    const swap = `${model.id}/${voice}>${current}`;
    if (!voices || !voice || voice === current || swapped.current === swap) return;
    swapped.current = swap;
    change.current({ model: model.id, voice: current });
  }, [voices, voice, current, model.id]);

  const pickModel = (next: SpeechModel) => {
    stop();
    onChange({ model: next.id, voice: next.voices.length ? keptVoice(next, next.voices, current) : current });
  };
  const pickVoice = (next: string) => {
    stop();
    onChange({ model: model.id, voice: next });
  };
  const pickLanguage = (next: string) => {
    if (voices) pickVoice(keptVoice(model, voices, current, next));
  };

  const replacement = model.replacedBy ? models.find((m) => m.id === model.replacedBy) : null;
  const { unit, monthHours } = useSpeechPricing();
  const cents = model.centsPerMinute + extraCents;
  const price = pricePer(cents, unit);
  const month = modelsAs === "table" && monthHours !== null ? ` · ${monthPrice(cents, monthHours)} a month` : "";
  const modelDescription = model.retires ? (
    <span className="text-[var(--accent-amber-text)]">
      Stops working {shortDate(model.retires)}
      {replacement ? ` · ${replacement.label} takes over` : ""}
    </span>
  ) : (
    `${modelsAs === "table" ? model.label : model.blurb} · ${price}${extraCents ? " with word timing" : ""}${month}`
  );

  const waiting =
    keySaved === false
      ? `Save the ${model.keyLabel} key to list its voices`
      : error
        ? null
        : "Asking Google for the voices…";
  const unavailable = keySaved === false ? "Save your key to hear it" : !voices ? "Loading voices…" : null;
  const currentVoice = voices?.find((v) => v.id === current);

  return (
    <>
      {modelsAs === "table" ? (
        <SettingsRow
          id={ids.model}
          label={modelLabel}
          description={modelDescription}
          footer={<SpeechModelTable models={models} value={model} onChange={pickModel} />}
        >
          <SpeechPriceSwitch />
        </SettingsRow>
      ) : (
        <SettingsRow id={ids.model} label={modelLabel} description={modelDescription}>
          <SpeechModelPicker models={models} value={model} onChange={pickModel} />
        </SettingsRow>
      )}
      {cloud && language && voices && (
        <SettingsRow
          id={ids.language}
          label="Language"
          description={`${inLanguage?.length ?? 0} ${model.label} ${inLanguage?.length === 1 ? "voice" : "voices"} in ${languageName(language)}`}
        >
          <SpeechLanguagePicker languages={languages} value={language} onChange={pickLanguage} />
        </SettingsRow>
      )}
      <SettingsRow
        id={ids.voice}
        label="Voice"
        description={cloud ? (waiting && !voices ? waiting : "Play ▶ to hear it first") : "Speaks the text's own language · play ▶ to hear it"}
        below={
          error ? (
            <p className="mt-1 max-w-[28rem] text-[11px] leading-snug break-words text-[var(--accent-amber-text)]">
              {error}
            </p>
          ) : undefined
        }
      >
        <div className="flex items-center gap-1.5">
          <VoiceSampleButton
            voice={`${model.id}/${current}`}
            name={currentVoice ? voiceName(currentVoice) : current}
            sample={sample}
            unavailable={unavailable}
            onPlay={play}
            onStop={stop}
          />
          {inLanguage && inLanguage.length > 0 ? (
            <SpeechVoicePicker voices={inLanguage} value={current} onChange={pickVoice} />
          ) : (
            <span className="w-44 rounded-md border border-dashed border-[var(--border)] px-2.5 py-1.5 text-xs text-[var(--text-muted)]">
              {error ? "No voices" : keySaved === false ? "Needs the key" : "Loading…"}
            </span>
          )}
        </div>
      </SettingsRow>
      {keyRow}
    </>
  );
}
