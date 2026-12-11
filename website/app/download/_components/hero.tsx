import type { ReleaseSummary } from "@/lib/downloads";
import { Builds } from "./builds";

const releaseDate = (value: string) =>
  new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(value),
  );

export function Hero({ release }: { release: ReleaseSummary | null }) {
  const facts = [
    release && `Version ${release.version}`,
    release?.publishedAt && releaseDate(release.publishedAt),
    "Free and open source",
  ].filter(Boolean);

  return (
    <section
      id="download"
      className="scroll-mt-20 pt-[clamp(5.5rem,12vh,8rem)] pb-16 sm:pb-20"
    >
      <div className="mx-auto max-w-3xl px-6">
        <h1 className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-600 bg-clip-text text-center text-4xl font-extrabold leading-[1.1] tracking-tight text-transparent sm:text-5xl dark:from-white dark:via-gray-100 dark:to-gray-400">
          Download lpm
        </h1>
        <p className="mb-10 mt-4 text-center text-sm tabular-nums text-gray-500 dark:text-gray-400">
          {facts.join(" · ")}
        </p>
        <Builds release={release} />
      </div>
    </section>
  );
}
