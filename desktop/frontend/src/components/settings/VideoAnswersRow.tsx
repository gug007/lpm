import { useSpeechModels } from "../../hooks/useSpeechModels";
import { MACHINE } from "../../machineWords";
import { rowProps } from "../../settings-registry";
import { PROVIDER_NAME } from "../../speech";
import { useSettingsStore } from "../../store/settings";
import { openVideoSettings } from "../../store/videoSettings";
import { DEFAULT_VIDEO_QUALITY, VIDEO_QUALITY_INFO } from "../../videoQuality";
import { useVideoVoice, videoVoiceSummary } from "../../videoVoice";
import { SettingsRow } from "../SettingsRow";
import { BTN_SECONDARY } from "../ui/buttons";
import { VIDEO_SPEECH } from "../videoSettings/videoSpeech";

// Who narrates video answers and how good they look, set in the window the
// Video button's hover card opens too.
export function VideoAnswersRow() {
  const voice = useVideoVoice();
  const models = useSpeechModels(VIDEO_SPEECH);
  const quality = useSettingsStore((s) => s.videoQuality ?? DEFAULT_VIDEO_QUALITY);
  const from = voice.narrator === "local" ? MACHINE.thisMachine : PROVIDER_NAME[voice.narrator];
  const { name } = videoVoiceSummary(voice, models);
  const narrates = name === from ? `${name} narrates` : `${name} narrates, from ${from}`;
  return (
    <SettingsRow
      {...rowProps("generate.videoAnswers", { description: `${narrates} · ${VIDEO_QUALITY_INFO[quality].name} quality` })}
    >
      <button type="button" onClick={openVideoSettings} className={BTN_SECONDARY}>
        Video settings
      </button>
    </SettingsRow>
  );
}
