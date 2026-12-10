import { ArrowDown, ListChecks } from "lucide-react";
import { HeroDownload } from "@/components/home/hero-download";

const LINK =
  "inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-gray-600 transition hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 dark:text-gray-400 dark:hover:text-white dark:focus-visible:ring-white";

export default function Hero() {
  return (
    <section className="relative overflow-hidden pt-[clamp(4.5rem,9.5vh,6.5rem)] pb-[clamp(0.5rem,2vh,1.25rem)] text-center">
      <div className="absolute inset-x-0 top-0 -z-10 h-[46rem] bg-[radial-gradient(circle_at_22%_12%,rgba(217,119,87,0.15),transparent_28%),radial-gradient(circle_at_78%_10%,rgba(16,163,127,0.14),transparent_27%)] dark:bg-[radial-gradient(circle_at_22%_12%,rgba(217,119,87,0.2),transparent_28%),radial-gradient(circle_at_78%_10%,rgba(16,163,127,0.18),transparent_27%)]" />
      <div className="mx-auto max-w-4xl px-6">
        <p className="mb-5 text-xs font-medium uppercase tracking-[0.25em] text-gray-500 dark:text-gray-400">
          Claude Code &amp; Codex · website sign-in
        </p>
        <h1 className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-600 bg-clip-text text-[2.25rem] font-extrabold leading-[1.06] tracking-tight text-transparent sm:text-5xl md:text-[clamp(2.75rem,6.2vh,3.75rem)] dark:from-white dark:via-gray-100 dark:to-gray-400">
          Let Claude Code and Codex log in to websites without seeing your password.
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-gray-600 sm:text-[17px] dark:text-gray-400">
          When an agent finds Sentry, Linear or your admin panel signed out, it asks lpm to sign it back in. You get a
          card on your computer and your phone saying which agent, which site and why. Allow it, and lpm types your
          saved login and the two-factor code into the page itself. The agent only hears &ldquo;signed in&rdquo;.
        </p>
        <div className="mt-[clamp(1.25rem,3vh,1.75rem)] flex flex-col items-center gap-3">
          <HeroDownload source="website-login-hero" />
          <div className="flex flex-wrap items-center justify-center gap-x-2">
            <a href="#demo" className={LINK}>
              <ArrowDown className="h-4 w-4" aria-hidden />
              Try it in the live demo
            </a>
            <a href="#how" className={LINK}>
              <ListChecks className="h-4 w-4" aria-hidden />
              How it works
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
