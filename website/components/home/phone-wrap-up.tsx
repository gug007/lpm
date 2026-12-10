import { Check } from "lucide-react";
import { PhoneStoreButton } from "@/components/phone-store-button";
import { HeroDownload } from "./hero-download";

const POINTS = [
  "Start every dev server in one click",
  "Give each coding agent its own copy",
  "See which agent needs you, even from your phone",
];

// Where a phone's home page stops: what lpm does in three lines, then the
// link sent on to a computer and the phone's own app. HeroDownload swaps to the
// send-link button once it knows it's on a phone, so the slot keeps that
// button's height and nothing below it moves.
export function PhoneWrapUp() {
  return (
    <section aria-labelledby="phone-wrap-up-heading" className="px-6 pt-8">
      <div className="mx-auto max-w-md rounded-2xl border border-gray-200 bg-white px-5 py-6 text-center dark:border-gray-800 dark:bg-white/[0.02]">
        <h2
          id="phone-wrap-up-heading"
          className="text-balance text-2xl font-bold tracking-tight text-gray-900 dark:text-white"
        >
          Try lpm on your computer
        </h2>
        <ul className="mx-auto mt-4 grid max-w-xs gap-2 text-left text-[15px] leading-snug text-gray-700 dark:text-gray-300">
          {POINTS.map((point) => (
            <li key={point} className="flex items-start gap-2.5">
              <Check
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-hidden
              />
              {point}
            </li>
          ))}
        </ul>
        <div className="mt-6 flex min-h-[84px] items-center justify-center">
          <HeroDownload source="home-phone-path" compact />
        </div>
        <div className="mt-6 flex flex-col items-center gap-3 border-t border-gray-200 pt-5 dark:border-gray-800">
          <p className="text-pretty text-[13px] leading-relaxed text-gray-600 dark:text-gray-400">
            Already on your computer? lpm Link tells your phone when an agent
            needs you, and lets you answer.
          </p>
          <PhoneStoreButton source="home-phone-path" variant="outline" />
        </div>
      </div>
    </section>
  );
}
