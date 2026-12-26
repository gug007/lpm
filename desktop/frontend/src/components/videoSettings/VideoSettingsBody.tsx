import type { ReactNode } from "react";
import { useShallow } from "zustand/react/shallow";
import { useSpeechModels } from "../../hooks/useSpeechModels";
import { useUsualVideoQuality } from "../../hooks/useVideoQuality";
import { useVideoSettingsInfo } from "../../hooks/useVideoSettingsInfo";
import { isMac } from "../../platform";
import { modelFor } from "../../speech";
import { saveSettings, useSettingsStore } from "../../store/settings";
import { useVideoSetup } from "../../store/videoSetup";
import { savedVideoQuality } from "../../videoQuality";
import { useVideoVoice, videoTiming } from "../../videoVoice";
import { SettingsSection } from "../SettingsSection";
import { CAPS_LABEL } from "../settings/sectionStyles";
import { BTN_PRIMARY } from "../ui/buttons";
import { VideoCloudRows } from "./VideoCloudRows";
import { VideoNarratorCards } from "./VideoNarratorCards";
import { VideoQualityRow } from "./VideoQualityRow";
import { VideoReadiness } from "./VideoReadiness";
import { VideoVoiceRow } from "./VideoVoiceRow";
import { VIDEO_SPEECH } from "./videoSpeech";

// Mounted only while the window is open, so the keys and folder are read fresh
// each time it opens. Only the picked narrator's settings show under the cards.
export function VideoSettingsBody({ onDone }: { onDone: () => void }) {
  const { narrator, voice } = useVideoVoice();
  const picked = useSettingsStore(useShallow((s) => ({ openai: s.videoOpenAiModel, google: s.videoGoogleModel })));
  const quality = useUsualVideoQuality();
  const { info, refresh } = useVideoSettingsInfo();
  const models = useSpeechModels(VIDEO_SPEECH);
  const localVoiceReady = useVideoSetup((s) => s.parts?.find((p) => p.id === "voice")?.ready ?? null);
  const keys = info?.keys ?? null;

  const footer = (status: ReactNode) => (
    <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-5 py-3">
      {status}
      <button type="button" onClick={onDone} className={`${BTN_PRIMARY} ml-auto shrink-0`}>
        Done
      </button>
    </div>
  );

  if (!isMac) {
    return (
      <>
        <p className="px-5 py-4 text-sm text-[var(--text-muted)]">
          Video answers are recorded on a Mac, so there's nothing to set here.
        </p>
        {footer(null)}
      </>
    );
  }

  const openaiModel = models ? modelFor(models, "openai", picked.openai) : null;
  const googleModel = models ? modelFor(models, "google", picked.google) : null;
  const cloudModel = narrator === "openai" ? openaiModel : narrator === "google" ? googleModel : null;

  const narratorIssue =
    narrator === "local" || !keys || !cloudModel
      ? null
      : !keys[cloudModel.key]
        ? `Add your ${cloudModel.keyLabel} key to use this voice`
        : narrator === "google" && videoTiming(keys, localVoiceReady) === "missing"
          ? "Add an OpenAI key or the local voice to time the words"
          : null;

  return (
    <>
      <div className="max-h-[68vh] overflow-y-auto px-5 pb-5">
        <p className={`mt-4 mb-2 px-0.5 ${CAPS_LABEL}`}>Who narrates</p>
        <VideoNarratorCards
          value={narrator}
          onChange={(next) => void saveSettings({ videoNarrator: next })}
          keys={keys}
          localVoiceReady={localVoiceReady}
          openaiModel={openaiModel}
          googleModel={googleModel}
        />
        <SettingsSection title={narrator === "local" ? "Voice" : "Voice and key"}>
          {narrator === "local" ? (
            <VideoVoiceRow
              value={voice ?? ""}
              sampleUnavailable={localVoiceReady === false ? "Install the local voice to hear it" : null}
              onChange={(next) => void saveSettings({ videoLocalVoice: next })}
            />
          ) : (
            models &&
            cloudModel && (
              <VideoCloudRows
                key={narrator}
                provider={narrator}
                models={models}
                model={cloudModel}
                voice={voice}
                keys={keys}
                localVoiceReady={localVoiceReady}
                onKeysChange={refresh}
              />
            )
          )}
        </SettingsSection>
        <SettingsSection title="Picture">
          <VideoQualityRow
            value={quality}
            onChange={(next) => void saveSettings({ videoQuality: savedVideoQuality(next) })}
          />
        </SettingsSection>
      </div>
      {footer(<VideoReadiness narratorIssue={narratorIssue} videosDir={info?.videosDir ?? null} />)}
    </>
  );
}
