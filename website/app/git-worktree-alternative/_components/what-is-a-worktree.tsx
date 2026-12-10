import { INLINE_CODE } from "./page-styles";

export default function WhatIsAWorktree() {
  return (
    <section id="what-is-a-git-worktree" className="pt-8 pb-2 sm:pt-10">
      <div className="mx-auto max-w-3xl px-6">
        <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-6 sm:p-8 dark:border-gray-800 dark:bg-white/[0.025]">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 dark:text-gray-400">
            The short answer
          </p>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl dark:text-gray-100">
            What is a Git worktree?
          </h2>
          <p className="mt-4 text-pretty text-sm leading-relaxed text-gray-600 sm:text-base dark:text-gray-400">
            A Git worktree is an extra working folder attached to a repository
            you already have, so you can check out a second branch without
            cloning. Each worktree has its own files, HEAD and index, and all of
            them share the same commits, branches, config and hooks. You make
            one with <code className={INLINE_CODE}>git worktree add</code>, and
            by default Git won&apos;t check out a branch that another worktree
            already has.
          </p>
        </div>
      </div>
    </section>
  );
}
