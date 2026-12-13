import { STACKS_BY_GROUP } from "@/lib/stacks";
import { StackCard } from "./stack-card";

export function StacksGrid() {
  return (
    <section id="stacks" className="scroll-mt-20 pb-16 sm:pb-20">
      <div className="mx-auto max-w-5xl space-y-12 px-6">
        {STACKS_BY_GROUP.map(({ group, stacks }) => (
          <div key={group}>
            <h2 className="mb-4 text-xs font-semibold uppercase tracking-widest text-gray-500 dark:text-gray-400">
              {group}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {stacks.map((stack) => (
                <StackCard key={stack.slug} stack={stack} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
