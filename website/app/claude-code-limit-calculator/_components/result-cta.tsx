import { HeroDownload } from "@/components/home/hero-download";

export default function ResultCta() {
  return (
    <div className="mx-auto mt-8 flex max-w-5xl flex-col items-center gap-5 text-center lg:flex-row lg:justify-between lg:gap-10 lg:px-6 lg:text-left">
      <div className="max-w-xl">
        <h2 className="text-balance text-xl font-bold tracking-tight text-gray-900 sm:text-2xl dark:text-white">
          Let lpm fill this in for you
        </h2>
        <p className="mt-2 text-pretty text-sm leading-relaxed text-gray-600 sm:text-base dark:text-gray-400">
          lpm is a free desktop app with this same card, filled in from your own
          Claude Code and Codex limits and kept up to date while you work. Codex
          needs no setup. Claude Code takes one click, on a Pro, Max or Ultra
          plan.
        </p>
      </div>
      <div className="shrink-0">
        <HeroDownload source="limit-calculator-result" bare />
      </div>
    </div>
  );
}
