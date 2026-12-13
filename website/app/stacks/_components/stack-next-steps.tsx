import Link from "next/link";
import { CodeBlock } from "@/components/config/code-block";
import { CODE, LINK, P } from "@/components/prose";
import { withCode } from "@/components/with-code";
import { docsPath } from "@/lib/docs-pages";
import { PARALLEL_PATH } from "@/lib/links";
import type { Stack } from "@/lib/stacks";
import { PortLadder } from "./port-ladder";

export function StackNextSteps({ stack }: { stack: Stack }) {
  const served = stack.services.find((s) => s.port);
  return (
    <section className="border-t border-gray-200 py-16 sm:py-20 dark:border-gray-800">
      <div className="mx-auto grid max-w-5xl gap-12 px-6 md:grid-cols-2 [&>*]:min-w-0">
        <div>
          <h2 className="text-balance text-2xl font-bold tracking-tight">
            Add the commands you run by hand
          </h2>
          <p className={`mt-3 ${P}`}>
            Detection writes the long-running services. Migrations, tests and
            consoles are{" "}
            <Link href={docsPath("actions")} className={LINK}>
              actions
            </Link>
            : buttons above the terminal that run once. Put them in the same
            file, or in <code className={CODE}>.lpm.yml</code>{" "}in the repo
            to share them with your team.
          </p>
          <div className="mt-5">
            <CodeBlock filename=".lpm.yml">{stack.actions}</CodeBlock>
          </div>
        </div>
        <div>
          <h2 className="text-balance text-2xl font-bold tracking-tight">
            Give each AI agent its own copy
          </h2>
          <p className={`mt-3 ${P}`}>
            Duplicate the project, or make a Git worktree, and every agent gets
            its own folder with these services.{" "}
            {withCode(stack.copies, CODE)}
          </p>
          {served?.port && (
            <PortLadder service={served.name} port={served.port} />
          )}
          <p className={`mt-5 ${P}`}>
            More in{" "}
            <Link href={docsPath("copies-and-worktrees")} className={LINK}>
              copies and worktrees
            </Link>{" "}
            and{" "}
            <Link href={PARALLEL_PATH} className={LINK}>
              running agents in parallel
            </Link>
            .
          </p>
        </div>
      </div>
    </section>
  );
}
