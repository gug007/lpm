import { ArrowDown } from "lucide-react";
import { AppStoreButton } from "@/components/app-store-button";
import WatchScreen from "./watch-screen";

const LINK =
  "inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-gray-600 transition hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 dark:text-gray-400 dark:hover:text-white dark:focus-visible:ring-white";

const LINEUP = [
  {
    src: "/lpm-link/watch-face.jpg",
    alt: "An Apple Watch face with lpm complications showing that 3 agents need you",
  },
  {
    src: "/lpm-link/watch-needs-you.jpg",
    alt: "lpm on Apple Watch listing a Claude permission prompt in billing-api and a Claude question in checkout-web",
  },
  {
    src: "/lpm-link/watch-command.jpg",
    alt: "A Claude Code permission prompt on Apple Watch showing the command it would run",
  },
];

export default function Hero() {
  return (
    <section className="relative overflow-hidden pt-[clamp(4.5rem,9.5vh,6.5rem)] text-center">
      <div className="absolute inset-x-0 top-0 -z-10 h-[46rem] bg-[radial-gradient(circle_at_22%_12%,rgba(217,119,87,0.15),transparent_28%),radial-gradient(circle_at_78%_10%,rgba(16,163,127,0.14),transparent_27%)] dark:bg-[radial-gradient(circle_at_22%_12%,rgba(217,119,87,0.2),transparent_28%),radial-gradient(circle_at_78%_10%,rgba(16,163,127,0.18),transparent_27%)]" />
      <div className="mx-auto max-w-4xl px-6">
        <p className="mb-5 text-xs font-medium uppercase tracking-[0.25em] text-gray-500 dark:text-gray-400">
          Claude Code &amp; Codex · Apple Watch
        </p>
        <h1 className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-600 bg-clip-text text-[2.25rem] font-extrabold leading-[1.06] tracking-tight text-transparent sm:text-5xl md:text-[clamp(2.75rem,6.2vh,3.75rem)] dark:from-white dark:via-gray-100 dark:to-gray-400">
          Answer your AI agents from your Apple Watch.
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-gray-600 sm:text-[17px] dark:text-gray-400">
          When Claude Code or Codex stops to ask permission, needs you to choose, or finishes a turn, the question is
          on your wrist and so is the answer. Allow or deny, pick a choice, reply, or start new work by voice, while
          the agents keep running on your computer.
        </p>
        <div className="mt-[clamp(1.25rem,3vh,1.75rem)] flex flex-col items-center gap-3">
          <AppStoreButton source="watch-hero" />
          <p className="text-[13px] text-gray-500 dark:text-gray-400">
            Free with lpm Link for iPhone. Pairs with lpm on your computer.
          </p>
          <a href="#get-it" className={LINK}>
            <ArrowDown className="h-4 w-4" aria-hidden />
            How to set it up
          </a>
        </div>
      </div>
      <div className="mt-[clamp(2rem,5vh,3.5rem)] bg-[radial-gradient(120%_90%_at_50%_0%,#1f2937_0%,#111113_65%)] px-6 pt-12 pb-10 sm:pt-16 sm:pb-14">
        <ul className="mx-auto grid max-w-3xl grid-cols-3 items-end gap-4 sm:gap-12">
          {LINEUP.map((shot, i) => (
            <li key={shot.src} className={i === 1 ? "-translate-y-3 sm:-translate-y-6" : ""}>
              <WatchScreen {...shot} priority sizes="(min-width: 640px) 240px, 30vw" />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
