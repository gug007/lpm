import { SectionHeader } from "@/components/section-header";
import { BUILT_INS } from "./built-ins-data";

export default function BuiltIns() {
  return (
    <section id="built-in" className="scroll-mt-20 py-16 sm:py-20">
      <div className="max-w-5xl mx-auto px-6">
        <SectionHeader
          eyebrow="Before you install anything"
          title="What Claude Code and Codex already do"
          description="Both can run several agents without another app. If you use only one of them, start here."
          className="mb-10"
        />
        <ul className="grid gap-4 sm:grid-cols-2">
          {BUILT_INS.map(({ name, href, what, stopsAt }) => (
            <li
              key={name}
              className="rounded-2xl border border-gray-200 p-5 dark:border-gray-800"
            >
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 decoration-gray-300 hover:decoration-gray-500 dark:decoration-gray-600 dark:hover:decoration-gray-400"
                >
                  {name}
                </a>
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {what}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                <span className="font-medium text-gray-900 dark:text-gray-100">
                  Where it stops:
                </span>{" "}
                {stopsAt}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
