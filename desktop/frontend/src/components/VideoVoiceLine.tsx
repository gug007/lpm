import { Cloud, Laptop } from "lucide-react";
import { useSpeechModels } from "../hooks/useSpeechModels";
import { openVideoSettings } from "../store/videoSettings";
import { useVideoVoice, videoVoiceSummary, type VideoMinutes } from "../videoVoice";
import { AnswerCardFoot } from "./AnswerCardFoot";
import { VIDEO_SPEECH } from "./videoSettings/videoSpeech";

// The foot of a video card: who will voice it, what that costs for a video of
// `minutes` or else for each minute, and the Video settings window to change it.
export function VideoVoiceLine({ minutes }: { minutes?: VideoMinutes }) {
  const voice = useVideoVoice();
  const models = useSpeechModels(VIDEO_SPEECH);
  const { name, note } = videoVoiceSummary(voice, models, minutes);
  const cloud = voice.narrator !== "local";
  const Icon = cloud ? Cloud : Laptop;

  return (
    <AnswerCardFoot
      icon={
        <Icon
          aria-hidden
          size={13}
          className={`shrink-0 ${cloud ? "text-[var(--accent-violet)]" : "text-[var(--accent-green)]"}`}
        />
      }
      onSettings={openVideoSettings}
      settingsLabel="Video settings"
    >
      <span className="text-[var(--text-primary)]">{name}</span>
      {note && ` · ${note}`}
    </AnswerCardFoot>
  );
}
