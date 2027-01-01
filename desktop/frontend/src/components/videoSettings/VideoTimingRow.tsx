import { useState } from "react";
import { VideoClearKey, VideoSetKey } from "../../../bridge/commands";
import { useSpeechPriceUnit } from "../../hooks/useSpeechPricing";
import { videoKeyRemovalText } from "../../keyUses";
import { MACHINE } from "../../machineWords";
import { pricePer, WHISPER_CENTS_PER_MINUTE } from "../../speech";
import { KeyNote, type KeyOutcome } from "../KeyNote";
import { OpenAIKeyField } from "../OpenAIKeyField";
import { SettingsRow } from "../SettingsRow";
import { NeededNote } from "../speech/NeededNote";

// A Google voice doesn't say when each word is spoken, and a video's clicks
// land on the words. OpenAI's Whisper times them with videos' OpenAI key, in
// any language; without one, the local voice's transcriber does, in English.
export function VideoTimingRow({
  openaiKey,
  localVoiceReady,
  onChange,
}: {
  openaiKey: boolean | null;
  localVoiceReady: boolean | null;
  onChange: () => void;
}) {
  const unit = useSpeechPriceUnit();
  const [note, setNote] = useState<KeyOutcome | null>(null);
  const description =
    note ? (
      <KeyNote note={note} />
    ) : openaiKey === null ? (
      "Checking…"
    ) : openaiKey ? (
      `Whisper times the words with your OpenAI key, in any language · ${pricePer(WHISPER_CENTS_PER_MINUTE, unit)}`
    ) : localVoiceReady ? (
      `Timed on ${MACHINE.thisMachine}, English only. An OpenAI key times every language`
    ) : localVoiceReady === null ? (
      "An OpenAI key times the words in any language, or the local voice in English"
    ) : (
      <NeededNote>An OpenAI key, or the local voice, times the words</NeededNote>
    );

  return (
    <SettingsRow label="Word timing" description={description}>
      <OpenAIKeyField
        saved={openaiKey}
        note={note}
        onNote={setNote}
        onSave={async (key) => {
          const kept = await VideoSetKey("openai", key);
          onChange();
          return kept;
        }}
        onClear={() => VideoClearKey("openai").then(onChange)}
        removal={videoKeyRemovalText("openai")}
      />
    </SettingsRow>
  );
}
