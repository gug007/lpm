const FEATURES = [
  { title: "Every project", body: "Which agent is working, done or waiting on you." },
  { title: "Answer an agent", body: "Allow, deny or reply from the push, or open the session." },
  { title: "Git review", body: "Read the diff, commit with an AI-written message, open a PR." },
  { title: "Automations", body: "Run, pause or edit automations and read every run." },
  { title: "Usage limits", body: "Claude and Codex 5‑hour and weekly windows, and your pace." },
  { title: "Apple Watch", body: "See which agent needs you and answer from your wrist." },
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
      <ol className="mt-5 grid gap-x-7 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ title, body }, i) => (
          <li key={title} className="flex gap-2.5 text-[13.5px] leading-snug">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[11px] font-semibold text-gray-600 dark:bg-white/[0.08] dark:text-gray-300"
            >
              {i + 1}
            </span>
            <span>
              <span className="block text-[15px] font-semibold text-gray-900 dark:text-gray-100">
                {title}
              </span>
              <span className="mt-0.5 block text-gray-600 dark:text-gray-400">{body}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
