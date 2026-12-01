import type { ReactNode } from "react";
import { AudioLines, ListChecks, Plus } from "lucide-react";
import { useTalkStore } from "../../store/talk";

interface TodoEmptyProps {
  // The project the list is for, named as the sidebar names it; null for
  // every project's list.
  project: string | null;
}

function Way({ icon, title, children, onClick }: { icon: ReactNode; title: string; children: ReactNode; onClick?: () => void }) {
  const body = (
    <>
      <span className="mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--bg-hover)] text-[var(--text-secondary)]">
        {icon}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[13px] font-medium text-[var(--text-primary)]">{title}</span>
        <span className="text-[12px] leading-snug text-[var(--text-muted)]">{children}</span>
      </span>
    </>
  );
  const box = "flex items-start gap-2.5 rounded-lg border border-[var(--border)] px-3 py-2.5 text-left";
  return onClick ? (
    <button type="button" onClick={onClick} className={`${box} transition-colors hover:bg-[var(--bg-hover)]`}>
      {body}
    </button>
  ) : (
    <div className={box}>{body}</div>
  );
}

// An empty list says what it's for and the three ways a to-do gets into it.
export function TodoEmpty({ project }: TodoEmptyProps) {
  const example = project ? `“Add a to-do for ${project}: add tests for the sign-in form”` : "“Add a to-do: add tests for the sign-in form”";
  return (
    <div className="flex flex-col gap-3 px-2.5 py-5">
      <div className="flex flex-col gap-1">
        <span className="text-[14px] font-semibold text-[var(--text-primary)]">
          {project ? `Nothing to do in ${project} yet` : "Nothing to do yet"}
        </span>
        <span className="text-[12px] text-[var(--text-secondary)]">
          Write down work for later, then run it with an agent when you're ready.
        </span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-2">
        <Way icon={<Plus size={13} />} title="Type it above">
          The first line is the title. All of it is the prompt. Return saves.
        </Way>
        <Way icon={<AudioLines size={13} />} title="Say it to Talk" onClick={() => useTalkStore.getState().open()}>
          {example}
        </Way>
        <Way icon={<ListChecks size={13} />} title="Keep a prompt for later">
          In any tab's composer, open the arrow beside Send and pick Save as to-do.
        </Way>
      </div>
    </div>
  );
}
