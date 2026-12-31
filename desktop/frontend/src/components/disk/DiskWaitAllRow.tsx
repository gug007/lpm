import { TEXT_ACTION } from "../ui/buttons";

/** Above the things in use: all of them cleaned once they're free, or none. */
export function DiskWaitAllRow({ waiting, onWait }: { waiting: boolean; onWait: (on: boolean) => void }) {
  return (
    <li className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-[var(--border)] pb-2">
      <span className="min-w-[45%] flex-1 text-pretty text-[var(--text-muted)]">
        lpm cleans each one once nothing has used it for 10 minutes.
      </span>
      <button
        type="button"
        onClick={() => onWait(!waiting)}
        className={`${TEXT_ACTION} -mr-1.5 shrink-0 text-[var(--text-primary)]!`}
      >
        {waiting ? "Cancel all" : "Clean all when they're free"}
      </button>
    </li>
  );
}
