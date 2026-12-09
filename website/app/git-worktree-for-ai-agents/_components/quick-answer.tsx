import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { CodeBlock } from "@/components/config/code-block";
import { WORKTREE_ALTERNATIVE_PATH } from "@/lib/links";

const CODE =
  "rounded bg-gray-200/70 px-1.5 py-0.5 font-mono text-[0.85em] text-gray-800 dark:bg-white/[0.07] dark:text-gray-200";

export default function QuickAnswer() {
  return (
    <section className="py-16 sm:py-20">
      <div className="max-w-3xl mx-auto px-6">
        <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-6 sm:p-8 dark:border-gray-800 dark:bg-white/[0.025]">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 dark:text-gray-400">
            The short answer
          </p>
          <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            What is .worktreeinclude?
          </h2>
          <div className="mt-4 space-y-4 text-sm sm:text-base leading-relaxed text-gray-600 dark:text-gray-400">
            <p>
              A file in your repository&apos;s root that lists the ignored
              files to copy into each new{" "}
              <a
                href="https://git-scm.com/docs/git-worktree"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-gray-900 underline decoration-gray-300 underline-offset-4 hover:decoration-gray-900 dark:text-gray-100 dark:decoration-gray-700 dark:hover:decoration-gray-100"
              >
                Git worktree
                <ExternalLink className="h-3 w-3" aria-hidden />
              </a>{" "}
              — usually <code className={CODE}>.env</code> files and local
              config, which a fresh checkout leaves behind. It uses{" "}
              <code className={CODE}>.gitignore</code> syntax, and only files
              that match a line and are ignored by Git get copied, so tracked
              files are never duplicated.
            </p>
          </div>

          <div className="mt-6">
            <CodeBlock filename=".worktreeinclude">
              .env
              {"\n"}.env.local
              {"\n"}config/secrets.json
            </CodeBlock>
          </div>

          <div className="mt-2 space-y-4 text-sm sm:text-base leading-relaxed text-gray-600 dark:text-gray-400">
            <p>
              Claude Code applies it to every worktree it creates:{" "}
              <code className={CODE}>claude --worktree</code> sessions,
              subagents with <code className={CODE}>isolation: worktree</code>,
              and parallel sessions in its desktop app — unless a{" "}
              <code className={CODE}>WorktreeCreate</code> hook makes the
              worktree, and then the hook has to copy the files. Codex applies
              it to the worktrees the ChatGPT desktop app manages. Git itself
              doesn&apos;t read it, so a worktree you make with{" "}
              <code className={CODE}>git worktree add</code> gets nothing
              copied.
            </p>
            <p>
              It carries files, not state: each worktree still needs its
              dependencies installed, uncommitted work stays in your main
              checkout, and every agent still shares your ports and databases.
              lpm Duplicate takes the other route: it can{" "}
              <Link
                href={WORKTREE_ALTERNATIVE_PATH}
                className="font-medium text-gray-900 underline decoration-gray-300 underline-offset-4 hover:decoration-gray-900 dark:text-gray-100 dark:decoration-gray-700 dark:hover:decoration-gray-100"
              >
                copy the project as it sits on your disk
              </Link>{" "}
              into a standalone project with its own Git repository — then
              start the agent in each one.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
