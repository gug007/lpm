import {
  BellRing,
  CalendarClock,
  FileDiff,
  FolderGit2,
  Gauge,
  Watch,
  type LucideIcon,
} from "lucide-react";

const FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: FolderGit2, title: "Every project", body: "Which agent is working, done or waiting on you." },
  { icon: BellRing, title: "Answer an agent", body: "Allow, deny or reply from the push, or open the session." },
  { icon: FileDiff, title: "Git review", body: "Read the diff, commit with an AI-written message, open a PR." },
  { icon: CalendarClock, title: "Automations", body: "Run, pause or edit automations and read every run." },
  { icon: Gauge, title: "Usage limits", body: "Claude and Codex 5‑hour and weekly windows, and your pace." },
  { icon: Watch, title: "Apple Watch", body: "See which agent needs you and answer from your wrist." },
];

// What else lpm Link does, read in one pass under the three screens.
export function DevicesCapabilities() {
  return (
    <div>
      <div className="flex flex-col-reverse gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
        <h3 className="text-balance text-lg font-bold tracking-tight text-gray-900 sm:text-xl dark:text-white">
          More than answering agents
        </h3>
        <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 dark:text-gray-400">
          Also in the phone app
        </p>
      </div>
      <ul className="mt-5 grid gap-x-7 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, body }) => (
          <li key={title} className="flex gap-3 text-[13.5px] leading-snug">
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gray-900 text-white dark:bg-white dark:text-gray-900"
            >
              <Icon className="h-[18px] w-[18px]" />
            </span>
            <span>
              <span className="block text-[15px] font-semibold text-gray-900 dark:text-gray-100">
                {title}
              </span>
              <span className="mt-0.5 block text-gray-600 dark:text-gray-400">{body}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
