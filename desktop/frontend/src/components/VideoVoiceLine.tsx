import { Cloud, Laptop } from "lucide-react";
import { useSpeechModels } from "../hooks/useSpeechModels";
import { useSpeechPriceUnit } from "../hooks/useSpeechPricing";
import { openVideoSettings } from "../store/videoSettings";
import { useVideoVoice, videoVoiceSummary } from "../videoVoice";
import { AnswerCardFoot } from "./AnswerCardFoot";
import { VIDEO_SPEECH } from "./videoSettings/videoSpeech";

// The foot of the Video button's hover card: who will voice the answer, what
// that costs, and the Video settings window to change it.
export function VideoVoiceLine() {
  const voice = useVideoVoice();
  const models = useSpeechModels(VIDEO_SPEECH);
  const { name, where, cost } = videoVoiceSummary(voice, models, useSpeechPriceUnit());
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
    >
      <span className="text-[var(--text-primary)]">{name}</span> · {where}
      {cost && ` · ${cost}`}
    </AnswerCardFoot>
  );
}
