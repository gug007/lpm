import { VideoClearKey, VideoSetKey } from "../../../bridge/commands";
import type { GenerateKeys } from "../../generate";
import { forgetSpeechVoices } from "../../hooks/useSpeechVoices";
import { modelsOf, type SpeechModel, type SpeechProvider } from "../../speech";
import { saveSettings } from "../../store/settings";
import { explaincastVoice, timingCents, videoSample, videoTiming } from "../../videoVoice";
import { CloudVoiceRows } from "../speech/CloudVoiceRows";
import { SpeechKeyRow } from "../speech/SpeechKeyRow";
import { VideoTimingRow } from "./VideoTimingRow";
import { VIDEO_SPEECH } from "./videoSpeech";

// The cloud narrator's model, voice and key, in the Keychain item explaincast
// reads: separate from lpm's own keys, so each can be billed and removed on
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
  const afterKey = () => {
    forgetSpeechVoices(VIDEO_SPEECH, model.key);
    onKeysChange();
  };
  const saved = keys ? keys[model.key] : null;
  const timedOnMac = !openai && videoTiming(keys, localVoiceReady) === "mac";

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
        extraCents={timingCents(timedOnMac)}
        keyRow={
          <SpeechKeyRow
            keyId={model.key}
            keyLabel={model.keyLabel}
            saved={saved}
            where="in the Keychain"
            scope="For videos only"
            autoFocus={saved === false}
            onSave={(key) => VideoSetKey(model.key, key).then(afterKey)}
            onClear={() => VideoClearKey(model.key).then(afterKey)}
          />
        }
      />
      {!openai && (
        <VideoTimingRow openaiKey={keys ? keys.openai : null} localVoiceReady={localVoiceReady} onChange={onKeysChange} />
      )}
    </>
  );
}
