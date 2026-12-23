import Link from "next/link";
import { voiceUrl, type UserVoice } from "./user-voices-data";

type Props = {
  voice: UserVoice;
  // The quote given the most room, beside a column of the others.
  lead?: boolean;
};

const CARD =
  "group flex w-full flex-col rounded-2xl border border-gray-200 transition-colors duration-200 hover:border-gray-300 dark:border-gray-800 dark:hover:border-gray-700";

// The discussion link stretches over its card, so the whole card still opens
// the quote's source while the subject link sits above it.
export function UserVoiceCard({ voice, lead = false }: Props) {
  return (
    <li className={`relative flex ${lead ? "sm:row-span-2" : ""}`}>
      <figure
        className={`${CARD} ${
          lead
            ? "bg-white p-5 sm:p-7 dark:bg-white/[0.04]"
            : "bg-gray-50/40 p-5 dark:bg-white/[0.02]"
        }`}
      >
        <blockquote
          className={
            lead
              ? "text-pretty text-lg font-medium leading-snug tracking-tight text-gray-900 sm:text-xl sm:leading-snug lg:text-[23px] lg:leading-[1.42] dark:text-white"
              : "text-pretty text-[15px] leading-relaxed text-gray-700 dark:text-gray-300"
          }
        >
          “{voice.quote}”
        </blockquote>
        <figcaption className="mt-auto flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 pt-5 text-xs text-gray-500 dark:text-gray-400">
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
  );
}
