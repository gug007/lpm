import Link from "next/link";
import { CodeBlock } from "@/components/config/code-block";
import { CODE, LINK, P } from "@/components/prose";
import { withCode } from "@/components/with-code";
import { PORT_IN_USE_PATH } from "@/lib/links";
import type { StackProblem } from "@/lib/stacks";

export function StackProblems({
  name,
  problems,
}: {
  name: string;
  problems: StackProblem[];
}) {
  return (
    <section
      id="errors"
      className="scroll-mt-20 border-t border-gray-200 py-16 sm:py-20 dark:border-gray-800"
    >
      <div className="mx-auto max-w-5xl px-6">
        <h2 className="text-balance text-2xl font-bold tracking-tight">
          When {name} won&apos;t start: common errors and fixes
        </h2>
        <p className={`mt-3 max-w-2xl ${P}`}>
          These come from {name} itself, so they apply with or without lpm. Each
          one shows the message as it&apos;s printed and what to do next. If a
          port keeps getting in the way, see{" "}
          <Link href={PORT_IN_USE_PATH} className={LINK}>
            how to free a port that&apos;s already in use
          </Link>
          .
        </p>
        <ul className="mt-6 divide-y divide-gray-200 dark:divide-gray-800">
          {problems.map((problem) => (
            <li
              key={problem.title}
              className="grid gap-x-12 gap-y-3 py-7 md:grid-cols-2 [&>*]:min-w-0"
            >
              <div>
                <h3 className="font-semibold text-gray-900 dark:text-gray-100">
                  {problem.title}
                </h3>
                {problem.message && (
                  <p className="mt-3 whitespace-pre-line border-l-2 border-red-300 pl-3 font-mono text-[13px] leading-relaxed text-gray-600 [overflow-wrap:anywhere] dark:border-red-900 dark:text-gray-400">
                    {problem.message}
                  </p>
                )}
              </div>
              <div>
                <p className={P}>{withCode(problem.body, CODE)}</p>
                {problem.fix && (
                  <div className="mt-4 [&>div]:mb-0">
                    <CodeBlock>{problem.fix}</CodeBlock>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
