import type { KeyboardEvent } from "react";
import { ArrowUpRight, Check, Cloud, Download, Globe, KeyRound, Languages, Laptop, ShieldCheck, Timer } from "lucide-react";
import type { GenerateKeys } from "../../generate";
import { useSpeechPriceUnit } from "../../hooks/useSpeechPricing";
import { MACHINE } from "../../machineWords";
import { isMac } from "../../platform";
import { PRICE_PER, speechPrice, type SpeechModel } from "../../speech";
import type { VideoNarrator } from "../../store/settings";
import { videoCents, videoTiming } from "../../videoVoice";
import { VideoNarratorCard, type NarratorFact } from "./VideoNarratorCard";

const NARRATORS: VideoNarrator[] = ["local", "openai", "google"];

const STEP: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

function keyFact(saved: boolean | null | undefined, picked: boolean): NarratorFact {
  return saved
    ? { Icon: Check, text: "Your key is saved", tone: "ok" }
    : { Icon: KeyRound, text: "Needs your own API key", tone: picked && saved === false ? "warn" : "muted" };
}

// The three narrators side by side, each with what a minute (or an hour) costs with its
// picked model and what picking it means, so the trade-off reads at a glance.
// A card is the radio button.
export function VideoNarratorCards({
  value,
  onChange,
  keys,
  localVoiceReady,
  openaiModel,
  googleModel,
}: {
  value: VideoNarrator;
  onChange: (narrator: VideoNarrator) => void;
  // Null while still unknown.
  keys: GenerateKeys | null;
  localVoiceReady: boolean | null;
  openaiModel: SpeechModel | null;
  googleModel: SpeechModel | null;
}) {
  const localFacts: NarratorFact[] = [
    { Icon: ShieldCheck, text: `Nothing leaves ${MACHINE.thisMachine}` },
    { Icon: Languages, text: "English only" },
  ];
  if (localVoiceReady === true) localFacts.push({ Icon: Check, text: "Installed · about 1 GB", tone: "ok" });
  if (localVoiceReady === false) localFacts.push({ Icon: Download, text: "About 1 GB to download, once" });

  const openaiFacts: NarratorFact[] = [
    { Icon: Globe, text: "Speaks most languages" },
    { Icon: ArrowUpRight, text: "Script goes to OpenAI" },
    keyFact(keys?.openai, value === "openai"),
  ];

  const timing = videoTiming(keys, localVoiceReady);
  const timedHere = timing === "here";
  const googleFacts: NarratorFact[] = [
    { Icon: Globe, text: "Speaks most languages" },
    { Icon: ArrowUpRight, text: "Script goes to Google" },
    keyFact(googleModel && keys ? keys[googleModel.key] : null, value === "google"),
  ];
  if (timedHere) googleFacts.push({ Icon: Timer, text: `Words timed on ${MACHINE.thisMachine}` });
  if (timing === "missing") {
    googleFacts.push({ Icon: Timer, text: "Timing needs an OpenAI key", tone: value === "google" ? "warn" : "muted" });
  }

  const pick = (narrator: VideoNarrator) => {
    if (narrator !== value) onChange(narrator);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = STEP[e.key];
    if (!step) return;
    e.preventDefault();
    const next = NARRATORS[(NARRATORS.indexOf(value) + step + NARRATORS.length) % NARRATORS.length];
    pick(next);
    (e.currentTarget.querySelector(`[data-narrator="${next}"]`) as HTMLElement | null)?.focus();
  };
  const unit = useSpeechPriceUnit();
  const price = (model: SpeechModel | null, here = false) => (model ? speechPrice(videoCents(model, here), unit) : "…");

  return (
    <div role="radiogroup" aria-label="Narrator" onKeyDown={onKeyDown} className="grid grid-cols-3 gap-2.5">
      <VideoNarratorCard
        narrator="local"
        on={value === "local"}
        onPick={pick}
        Icon={Laptop}
        title={isMac ? "On this Mac" : MACHINE.ThisMachine}
        price="Free"
        caption="Kokoro"
        facts={localFacts}
      />
      <VideoNarratorCard
        narrator="openai"
        on={value === "openai"}
        onPick={pick}
        Icon={Cloud}
        title="OpenAI"
        price={price(openaiModel)}
        per={PRICE_PER[unit].words}
        caption={openaiModel?.label}
        facts={openaiFacts}
      />
      <VideoNarratorCard
        narrator="google"
        on={value === "google"}
        onPick={pick}
        Icon={Cloud}
        title="Google"
        price={price(googleModel, timedHere)}
        per={PRICE_PER[unit].words}
        caption={googleModel?.label}
        facts={googleFacts}
      />
    </div>
  );
}
