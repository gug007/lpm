import { ArrowRight } from "lucide-react";
import { QUESTION_PUSH } from "@/components/home/paired-devices-data";
import { AskMac } from "@/components/home/paired-devices-ask-mac";
import { PhoneFrame } from "@/components/home/paired-devices-phone-frame";
import { PhoneLock } from "@/components/home/paired-devices-phone-lock";
import { WatchReplica } from "@/components/home/paired-devices-watch";

const STEP = "mb-4 text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500 dark:text-gray-400";

const ARROW = (
  <ArrowRight
    aria-hidden="true"
    className="hidden h-6 w-6 text-gray-300 lg:block dark:text-gray-600"
    strokeWidth={1.75}
  />
);

// One question followed across three screens: asked in the terminal on the
// computer, pushed to the phone with its choices as buttons, and passed on to
// the Watch with the same buttons. Below lg the laptop takes a row of its own.
export function AskTrail({ computer }: { computer: string }) {
  return (
    <div aria-hidden="true" className="relative">
      <div className="pointer-events-none absolute -inset-x-8 -inset-y-10 bg-grid" />
      <div className="relative grid grid-cols-[auto_auto] items-center justify-center gap-x-6 gap-y-12 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] lg:gap-x-6">
        <figure className="col-span-2 mx-auto w-full max-w-[40rem] lg:col-span-1">
          <figcaption className={STEP}>1 · On your {computer}</figcaption>
          <AskMac />
        </figure>
        {ARROW}
        <figure>
          <figcaption className={STEP}>2 · In your pocket</figcaption>
          {/* Zoomed, not narrowed, on a phone, so the notification keeps
              the same lines and still fits above the home indicator. */}
          <PhoneFrame className="w-[14.5rem] max-sm:[zoom:0.78]">
            <PhoneLock push={QUESTION_PUSH} notified expanded pressed={false} />
          </PhoneFrame>
        </figure>
        {ARROW}
        <figure>
          <figcaption className={STEP}>3 · Or on your wrist</figcaption>
          {/* Zoomed, so its small print reads like the phone's beside it. */}
          <div className="py-7 min-[390px]:[zoom:1.2] sm:[zoom:1.6] lg:[zoom:1.4] xl:[zoom:1.6]">
            <WatchReplica notified expanded push={QUESTION_PUSH} />
          </div>
        </figure>
      </div>
    </div>
  );
}
