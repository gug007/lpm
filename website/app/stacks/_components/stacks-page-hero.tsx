import type { ReactNode } from "react";
import { ArrowDown } from "lucide-react";
import { HeroDownload } from "@/components/home/hero-download";
import type { DownloadSource } from "@/lib/analytics";

type Props = {
  eyebrow: ReactNode;
  title: string;
  intro: ReactNode;
  source: DownloadSource;
  jumpHref: string;
  jumpLabel: string;
};

export function StacksPageHero({ eyebrow, title, intro, source, jumpHref, jumpLabel }: Props) {
  return (
    <section className="pb-[clamp(2rem,5vh,3.5rem)] pt-[clamp(5.5rem,12vh,8rem)] text-center">
      <div className="mx-auto max-w-4xl px-6">
        <div className="mb-5 flex items-center justify-center gap-1 text-xs font-medium uppercase tracking-[0.25em] text-gray-500 dark:text-gray-400">
          {eyebrow}
        </div>
        <h1 className="text-balance bg-gradient-to-br from-gray-900 via-gray-800 to-gray-600 bg-clip-text text-[2.25rem] font-extrabold leading-[1.06] tracking-tight text-transparent sm:text-5xl md:text-[clamp(2.75rem,6.2vh,3.75rem)] dark:from-white dark:via-gray-100 dark:to-gray-400">
          {title}
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-relaxed text-gray-600 sm:text-[17px] dark:text-gray-400">
          {intro}
        </p>
        <div className="mt-[clamp(1.25rem,3vh,1.75rem)] flex justify-center">
          <HeroDownload source={source} />
        </div>
        <a
          href={jumpHref}
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 px-3 py-2 text-sm font-medium text-gray-500 transition-colors hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
        >
          {jumpLabel}
          <ArrowDown className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>
    </section>
  );
}
