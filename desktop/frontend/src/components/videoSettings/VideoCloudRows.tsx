import { VideoClearKey, VideoSetKey } from "../../../bridge/commands";
import type { GenerateKeys } from "../../generate";
import { forgetSpeechVoices } from "../../hooks/useSpeechVoices";
import { videoKeyRemovalText } from "../../keyUses";
import { modelsOf, type SpeechModel, type SpeechProvider } from "../../speech";
import { platform, type Platform } from "../../platform";
import { saveSettings } from "../../store/settings";
import { explaincastVoice, timingCents, videoSample, videoTiming } from "../../videoVoice";
import { CloudVoiceRows } from "../speech/CloudVoiceRows";
import { SpeechKeyRow } from "../speech/SpeechKeyRow";
import { VideoTimingRow } from "./VideoTimingRow";
import { VIDEO_SPEECH } from "./videoSpeech";

const KEPT: Record<Platform, string> = {
  macos: "in the Keychain",
  windows: "in Credential Manager",
  linux: "on this computer",
};

// The cloud narrator's model, voice and key, kept where explaincast reads
// it: separate from lpm's own keys, so each can be billed and removed on
// its own. A Google voice also needs its words timed.
export function VideoCloudRows({
  provider,
  models,
  model,
  voice,
  keys,
  localVoiceReady,
  onKeysChange,
}: {
  provider: SpeechProvider;
  models: SpeechModel[];
  model: SpeechModel;
  voice: string | undefined;
  keys: GenerateKeys | null;
  localVoiceReady: boolean | null;
  onKeysChange: () => void;
}) {
  const openai = provider === "openai";
  const afterKey = <T,>(outcome: T): T => {
    forgetSpeechVoices(VIDEO_SPEECH, model.key);
    onKeysChange();
    return outcome;
  };
  const saved = keys ? keys[model.key] : null;
  const timedHere = !openai && videoTiming(keys, localVoiceReady) === "here";

  return (
    <>
      <CloudVoiceRows
        commands={VIDEO_SPEECH}
        models={modelsOf(models, provider)}
        model={model}
        voice={voice}
        keySaved={saved}
        onChange={({ model: id, voice: next }) =>
          void saveSettings(
            openai ? { videoOpenAiModel: id, videoCloudVoice: next } : { videoGoogleModel: id, videoGoogleVoice: next },
          )
        }
        loadSample={(m, v) => videoSample(explaincastVoice(provider, m, v))}
        extraCents={timingCents(timedHere)}
        keyRow={
          <SpeechKeyRow
            key={model.key}
            keyId={model.key}
            keyLabel={model.keyLabel}
            saved={saved}
            where={KEPT[platform]}
            scope="For videos only"
            autoFocus={saved === false}
            onSave={(key) => VideoSetKey(model.key, key).then(afterKey)}
            onClear={() => VideoClearKey(model.key).then(afterKey)}
            removal={videoKeyRemovalText(model.key)}
          />
        }
      />
      {!openai && (
        <VideoTimingRow openaiKey={keys ? keys.openai : null} localVoiceReady={localVoiceReady} onChange={onKeysChange} />
      )}
    </>
  );
}
