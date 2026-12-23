import type { DownloadSource } from "@/lib/analytics";
import { CtaReceipt } from "./cta-receipt";
import { HeroDownload } from "./hero-download";

type Props = {
  source?: DownloadSource;
  // The home page sets its sections closer together than the lesson pages do.
  tight?: boolean;
};

export function CtaBand({ source = "home-cta", tight = false }: Props) {
  return (
    <section className={tight ? "pb-10 sm:pb-12" : "pt-6 pb-14 sm:pt-8 sm:pb-16"}>
      <div className="mx-auto max-w-5xl px-6">
        <div className="flex flex-col items-center gap-10 border-t border-gray-200 pt-10 text-center lg:flex-row lg:justify-between lg:gap-14 lg:pt-12 lg:text-left dark:border-gray-800">
          <div className="max-w-xl">
            <h2 className="text-balance text-2xl font-bold tracking-tight text-gray-900 sm:text-[1.75rem] dark:text-white">
              Run it on a project you already have
            </h2>
            <p className="mt-2 text-balance text-sm leading-relaxed text-gray-500 sm:text-base dark:text-gray-400">
              Add a folder, press Start, open Claude Code or Codex.
            </p>
            <div className="mt-6 lg:[&>div]:items-start">
              <HeroDownload source={source} bare />
            </div>
          </div>
          <CtaReceipt />
        </div>
      </div>
    </section>
  );
}
