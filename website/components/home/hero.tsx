import { HeroAgents } from "./hero-agents";
import { HeroCta } from "./hero-cta";
import { HeroDrift } from "./hero-drift";

// The interactive demo sits directly below and has to reach the first
// viewport, so the hero's vertical rhythm tracks viewport height rather than
// stepping at width breakpoints.
export function Hero() {
  return (
    <section
      id="hero"
      className="relative pt-[clamp(4.5rem,9.5vh,6.5rem)] pb-[clamp(1.25rem,3vh,2rem)] text-center"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-grid"
      />
      <HeroDrift />
      <div className="relative mx-auto max-w-5xl px-6">
        {/* Where the gutters carry the marks, the row stays for screen
            readers only. */}
        <div className="gutters:sr-only">
          <HeroAgents />
        </div>
        <h1 className="text-balance bg-gradient-to-br from-gray-900 via-gray-800 to-gray-600 bg-clip-text text-[clamp(1.6rem,8.2vw,2.25rem)] font-extrabold leading-[1.06] tracking-tight text-transparent sm:text-[2.625rem] md:text-[clamp(2.75rem,min(6.2vh,6.6vw),3.75rem)] dark:from-white dark:via-gray-100 dark:to-gray-400">
          Run AI coding agents in parallel, next to your dev servers
        </h1>
        <p className="mx-auto mt-5 max-w-3xl text-balance text-base leading-relaxed text-gray-600 sm:text-[17px] dark:text-gray-400">
          <strong className="font-semibold text-gray-900 sm:block dark:text-gray-100">
            Free and open source, for Mac, Windows and Linux, with a free phone
            app.
          </strong>{" "}
          Start every service in one click, give each agent its own copy, and
          answer the one that needs you, at your desk or on your phone.
        </p>

        <div className="mx-auto mt-[clamp(1.25rem,3vh,1.75rem)] max-w-5xl">
          <HeroCta appStoreSource="home-hero" offerInHeadline />
        </div>
      </div>
    </section>
  );
}
