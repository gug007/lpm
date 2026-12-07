import Image from "next/image";
import Link from "next/link";
import { MOBILE_PATH } from "@/lib/links";

// Real lpm Link screens from Demo Mode, back to front. Sizes are in em of a
// 1152px-wide stage, so the whole fan scales with the column.
const PHONES = [
  { src: "/lpm-link/phone-projects.jpg", dx: -33, top: 8.6, rot: -9, z: 1 },
  { src: "/lpm-link/phone-usage.jpg", dx: 33, top: 8.6, rot: 9, z: 1 },
  { src: "/lpm-link/phone-diff.jpg", dx: -16.8, top: 4.6, rot: -4.5, z: 2 },
  {
    src: "/lpm-link/phone-automations.jpg",
    dx: 16.8,
    top: 4.6,
    rot: 4.5,
    z: 2,
  },
  { src: "/lpm-link/phone-answer.jpg", dx: 0, top: 3, rot: 0, z: 3 },
];

const FEATURES = [
  {
    title: "Every project",
    body: "Which agent is working, done or waiting on you.",
  },
  {
    title: "Answer an agent",
    body: "Allow, deny or reply from the push, or open the session.",
  },
  {
    title: "Git review",
    body: "Read the diff, commit with an AI-written message, open a PR.",
  },
  {
    title: "Automations",
    body: "Run, pause or edit automations and read every run.",
  },
  {
    title: "Usage limits",
    body: "Claude and Codex 5‑hour and weekly windows, and your pace.",
  },
  {
    title: "Apple Watch",
    body: "See which agent needs you and answer from your wrist.",
  },
];

export function DevicesCapabilities() {
  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 dark:text-gray-400">
            Also in the phone app
          </p>
          <h3 className="mt-2 text-balance text-xl font-bold tracking-tight sm:text-2xl">
            More than answering agents
          </h3>
        </div>
        <Link
          href={MOBILE_PATH}
          className="inline-flex min-h-11 items-center self-start text-sm font-medium text-gray-700 underline decoration-gray-300 underline-offset-4 transition-colors hover:text-gray-900 hover:decoration-current sm:self-auto dark:text-gray-300 dark:decoration-gray-600 dark:hover:text-white"
        >
          See the phone app
        </Link>
      </div>

      {/* The list below names every screen, so the fan is only decoration. */}
      <div aria-hidden="true" className="@container mt-6 sm:mt-8">
        <div className="relative h-[37.2em] overflow-hidden rounded-[28px] bg-gray-100 text-[length:max(100cqw/115.2,5.6px)] dark:bg-[#1a1a1a]">
          {PHONES.map(({ src, dx, top, rot, z }) => (
            <div
              key={src}
              className="absolute w-[18.8em] origin-bottom rounded-[3.6em] bg-[#0b0b0c] p-[0.5em] shadow-[0_3em_5em_-2.8em_rgba(17,24,39,0.6),0_0_0_1px_rgba(0,0,0,0.12)]"
              style={{
                left: `calc(50% + ${dx - 9.4}em)`,
                top: `${top}em`,
                zIndex: z,
                transform: `rotate(${rot}deg)`,
              }}
            >
              <Image
                src={src}
                alt=""
                width={400}
                height={870}
                sizes="190px"
                className="block h-auto w-full rounded-[3.1em]"
              />
            </div>
          ))}
          <Image
            src="/lpm-link/watch-permission.jpg"
            alt=""
            width={416}
            height={496}
            sizes="140px"
            className="absolute left-[calc(50%+7.6em)] top-[17.6em] z-[4] w-[13.6em] rounded-[19%/16%] shadow-[0_0_0_0.6em_#050506,0_0_0_0.7em_#3a3a40,0_2.4em_4em_-1.4em_rgba(0,0,0,0.55)]"
          />
          <div className="absolute inset-x-0 bottom-0 z-[5] h-[7.2em] bg-gradient-to-b from-gray-100/0 to-gray-100 dark:from-[#1a1a1a]/0 dark:to-[#1a1a1a]" />
        </div>
      </div>

      <ol className="mt-8 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ title, body }, i) => (
          <li key={title} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-xs font-semibold text-gray-600 dark:bg-gray-800 dark:text-gray-300"
            >
              {i + 1}
            </span>
            <span>
              <span className="block text-[15px] font-semibold text-gray-900 dark:text-gray-100">
                {title}
              </span>
              <span className="mt-0.5 block text-[13.5px] leading-snug text-gray-600 dark:text-gray-400">
                {body}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
