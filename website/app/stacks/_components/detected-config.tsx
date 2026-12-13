import { Check } from "lucide-react";
import { CodeBlock } from "@/components/config/code-block";
import { SectionHeader } from "@/components/section-header";
import type { Stack } from "@/lib/stacks";
import { CODE } from "@/components/prose";
import { withCode } from "@/components/with-code";
import { RepoTree } from "./repo-tree";

export function DetectedConfig({ stack }: { stack: Stack }) {
  return (
    <section id="detected" className="scroll-mt-20 py-16 sm:py-20">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          title={`What lpm writes for a ${stack.name} repo`}
          description="Add the folder on the left and lpm writes the file on the right. This page shows what lpm's detector writes for that folder, and a test keeps the page and the app in step."
          className="mb-10"
        />
        <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
          <RepoTree project={stack.project} files={stack.files} />
          <CodeBlock filename={`~/.lpm/projects/${stack.project}.yml`}>
            {stack.yaml}
          </CodeBlock>
        </div>
        <h3 className="mt-10 font-semibold text-gray-900 dark:text-gray-100">
          What lpm looked at
        </h3>
        <ul className="mt-4 grid gap-x-10 gap-y-3 md:grid-cols-2">
          {stack.reads.map((line) => (
            <li
              key={line}
              className="flex gap-2.5 text-sm leading-relaxed text-gray-600 dark:text-gray-400"
            >
              <Check
                className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-500"
                aria-hidden
              />
              <span>
                {withCode(line, CODE)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
