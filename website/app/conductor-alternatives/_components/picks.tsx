import { SectionHeader } from "@/components/section-header";
import { ALTERNATIVES } from "./alternatives-data";

const LINK_CLASS =
  "underline underline-offset-2 decoration-gray-300 hover:text-gray-900 hover:decoration-gray-500 dark:decoration-gray-600 dark:hover:text-white";

export default function Picks() {
  return (
    <section id="picks" className="scroll-mt-20 py-16 sm:py-20">
      <div className="max-w-5xl mx-auto px-6">
        <SectionHeader
          eyebrow="The alternatives"
          title="Ten Conductor alternatives, and who each one suits"
          description="lpm is ours. The other nine are the ones we would point you to if it did not exist."
          className="mb-10"
        />

        <ol className="divide-y divide-gray-200 rounded-2xl border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
          {ALTERNATIVES.map((tool, i) => (
            <li
              key={tool.name}
              className="grid gap-x-6 gap-y-1.5 px-5 py-5 md:grid-cols-[10rem_14rem_1fr] md:items-baseline"
            >
              <div className="flex items-baseline gap-2.5">
                <span className="w-5 shrink-0 text-xs tabular-nums text-gray-400 dark:text-gray-500">
                  {i + 1}
                </span>
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                  {tool.href.startsWith("/") ? (
                    tool.name
                  ) : (
                    <a
                      href={tool.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={LINK_CLASS}
                    >
                      {tool.name}
                    </a>
                  )}
                </h3>
              </div>
              <p className="pl-[1.875rem] text-sm font-medium text-gray-700 md:pl-0 dark:text-gray-300">
                {tool.bestFor}
              </p>
              <div className="pl-[1.875rem] text-sm leading-relaxed text-gray-600 md:pl-0 dark:text-gray-400">
                <p>{tool.why}</p>
                <p className="mt-1.5 text-gray-500 dark:text-gray-500">
                  {tool.goodToKnow}
                </p>
                <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-500">
                  {tool.price === "$0" ? "Free" : tool.price} · {tool.source} ·{" "}
                  {tool.runsOn}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
