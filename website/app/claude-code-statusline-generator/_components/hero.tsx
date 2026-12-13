import { ArrowDown, ArrowRight, Check } from "lucide-react";
import { CLAUDE_DOT, CODEX_DOT } from "@/app/claude-code-codex-token-usage/_components/page-styles";
import { HERO_SAMPLES } from "./hero-sample-data";
import { HeroSampleLine } from "./hero-sample-line";

const PRIMARY =
  "group inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-gray-900 px-6 text-[15px] font-semibold text-white shadow-[0_8px_24px_-12px_rgba(17,24,39,0.6)] transition-colors hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:shadow-none dark:hover:bg-gray-200";

const SECONDARY =
  "group inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium text-gray-600 transition-colors hover:text-gray-950 dark:text-gray-400 dark:hover:text-white";

const CHIP =
  "inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white/70 px-2.5 py-1 text-xs text-gray-600 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-400";

const TRUST = ["Free", "No sign-up", "Runs in your browser"];

export default function Hero() {
  return (
    <section className="relative overflow-hidden pt-[clamp(4.75rem,10.5vh,6.5rem)] pb-[clamp(1.75rem,4vh,2.75rem)]">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 -z-10 h-[36rem] bg-[radial-gradient(circle_at_24%_10%,rgba(217,119,87,0.16),transparent_32%),radial-gradient(circle_at_76%_8%,rgba(16,163,127,0.13),transparent_30%)] dark:bg-[radial-gradient(circle_at_24%_10%,rgba(217,119,87,0.2),transparent_32%),radial-gradient(circle_at_76%_8%,rgba(16,163,127,0.17),transparent_30%)]"
      />
      <div className="mx-auto max-w-5xl px-6 text-center">
        <h1 className="text-balance bg-gradient-to-br from-gray-900 via-gray-800 to-gray-600 bg-clip-text text-[2.25rem] font-extrabold leading-[1.06] tracking-tight text-transparent sm:text-5xl md:text-[clamp(2.75rem,6.2vh,3.75rem)] dark:from-white dark:via-gray-100 dark:to-gray-400">
          Claude Code statusline generator
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-pretty text-base leading-relaxed text-gray-600 sm:text-lg dark:text-gray-400">
          Pick what your status line shows, see it live, and copy a ready
          script.
        </p>

        <div className="mt-[clamp(1.25rem,3vh,1.75rem)]">
          <HeroSampleLine samples={HERO_SAMPLES} />
        </div>

        <div className="mt-[clamp(1.25rem,3vh,1.75rem)] flex flex-col items-center justify-center gap-2 sm:flex-row sm:gap-4">
          <a href="#generator" className={PRIMARY}>
            Build your statusline
            <ArrowDown
              className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:translate-y-0.5"
              aria-hidden
            />
          </a>
          <a href="#codex" className={SECONDARY}>
            <span
              aria-hidden
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: CODEX_DOT }}
            />
            Using Codex? Get the config.toml lines
            <ArrowRight
              className="h-3.5 w-3.5 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5"
              aria-hidden
            />
          </a>
        </div>

        <ul
          aria-label="About this generator"
          className="mt-4 flex flex-wrap items-center justify-center gap-2"
        >
          {TRUST.map((label) => (
            <li key={label} className={CHIP}>
              <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden />
              {label}
            </li>
          ))}
          <li className={CHIP}>
            <span aria-hidden className="flex -space-x-0.5">
              <span
                className="h-2 w-2 rounded-full ring-1 ring-white dark:ring-gray-950"
                style={{ backgroundColor: CLAUDE_DOT }}
              />
              <span
                className="h-2 w-2 rounded-full ring-1 ring-white dark:ring-gray-950"
                style={{ backgroundColor: CODEX_DOT }}
              />
            </span>
            Claude Code + Codex
          </li>
        </ul>
      </div>
    </section>
  );
}
