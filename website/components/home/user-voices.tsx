import { ArrowRight, Plus } from "lucide-react";
import { DISCUSSIONS_URL } from "@/lib/links";
import { UserVoiceCard } from "./user-voice-card";
import { USER_VOICES } from "./user-voices-data";

export function UserVoices() {
  return (
    <div className="mb-8 lg:-mx-16">
      <ul className="grid gap-3 sm:grid-cols-[1.55fr_1fr]">
        {USER_VOICES.map((voice, i) => (
          <UserVoiceCard key={voice.discussion} voice={voice} lead={i === 0} />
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
