import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HeroDownload } from "@/components/home/hero-download";
import { STATUSLINE_PATH } from "@/lib/links";

export default function Cta() {
  return (
    <section id="download" className="px-6 pt-4 pb-20 sm:pb-24">
      <div className="relative isolate mx-auto max-w-4xl overflow-hidden rounded-3xl border border-gray-200 bg-white px-6 py-12 text-center sm:px-12 sm:py-16 dark:border-gray-800 dark:bg-white/[0.02]">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_18%_0%,rgba(217,119,87,0.14),transparent_45%),radial-gradient(circle_at_82%_0%,rgba(16,163,127,0.12),transparent_45%)] dark:bg-[radial-gradient(circle_at_18%_0%,rgba(217,119,87,0.18),transparent_45%),radial-gradient(circle_at_82%_0%,rgba(16,163,127,0.15),transparent_45%)]"
        />
        <p className="text-xs font-medium uppercase tracking-[0.25em] text-gray-500 dark:text-gray-400">
          lpm desktop app
        </p>
        <h2 className="mt-4 text-balance bg-gradient-to-br from-gray-900 via-gray-800 to-gray-600 bg-clip-text text-3xl font-extrabold leading-[1.1] tracking-tight text-transparent sm:text-4xl dark:from-white dark:via-gray-100 dark:to-gray-400">
          Change your line later with a few clicks
        </h2>
        <p className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-relaxed text-gray-600 dark:text-gray-400">
          lpm is a free, open-source app that runs your dev projects and AI
          agents side by side. Its statusline editor writes the same Claude Code
          and Codex settings with a live preview, so there&apos;s no script to
          edit, and its sidebar keeps your 5-hour and weekly limits in view.
        </p>
        <div className="mt-8 flex justify-center">
          <HeroDownload source="statusline-generator-cta" />
        </div>
        <Link
          href={STATUSLINE_PATH}
          className="group mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-gray-600 transition-colors hover:text-gray-950 dark:text-gray-400 dark:hover:text-white"
        >
          See the statusline editor
          <ArrowRight
            className="h-3.5 w-3.5 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
      </div>
    </section>
  );
}
