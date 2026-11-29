import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { DISCUSSIONS_URL } from "@/lib/links";
import { USER_VOICES, voiceUrl } from "./user-voices-data";

// The discussion link stretches over its card, so the whole card still opens
// the quote's source while the subject link sits above it.
export function UserVoices() {
  return (
    <div className="mb-8 lg:-mx-16">
      <ul className="grid gap-3 sm:grid-cols-3">
        {USER_VOICES.map((voice) => (
          <li key={voice.discussion} className="relative flex">
            <figure className="group flex w-full flex-col rounded-2xl border border-gray-200 bg-gray-50/40 p-5 transition-colors duration-200 hover:border-gray-300 dark:border-gray-800 dark:bg-white/[0.02] dark:hover:border-gray-700">
              <blockquote className="text-pretty text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                “{voice.quote}”
              </blockquote>
              <figcaption className="mt-auto flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 pt-4 text-xs text-gray-500 dark:text-gray-400">
                <span>
                  <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    {voice.author}
                  </span>
                  {voice.about && (
                    <>
                      {" "}on{" "}
                      <Link
                        href={voice.about.href}
                        className="relative z-10 underline decoration-gray-300 underline-offset-4 hover:text-gray-900 hover:decoration-current dark:decoration-gray-600 dark:hover:text-white"
                      >
                        {voice.about.label}
                      </Link>
                    </>
                  )}
                </span>
                <a
                  href={voiceUrl(voice)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tabular-nums underline-offset-4 decoration-gray-300 after:absolute after:inset-0 after:rounded-2xl after:content-[''] group-hover:underline dark:decoration-gray-600"
                >
                  Discussion #{voice.discussion}
                  <span className="sr-only"> on GitHub</span>
                </a>
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
      <a
        href={DISCUSSIONS_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="group mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border border-dashed border-gray-300 px-5 py-4 transition-colors duration-200 hover:border-gray-400 dark:border-gray-700 dark:hover:border-gray-500"
      >
        <span className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-dashed border-gray-300 text-gray-500 dark:border-gray-600 dark:text-gray-400">
            <Plus className="h-4 w-4" aria-hidden />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              Using lpm?
            </span>
            <span className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Say what you use it for, in a line or two. A quote only goes here
              with its author&rsquo;s OK.
            </span>
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-[13px] font-medium text-gray-700 group-hover:text-gray-900 dark:text-gray-300 dark:group-hover:text-white">
          Post in GitHub Discussions
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </span>
      </a>
    </div>
  );
}
