import { groupCommits, groupMove, type AutoPullGroup } from "../autoPullGroups";

interface AutoPullRowsProps {
  groups: AutoPullGroup[];
  onUndo: (group: AutoPullGroup) => void;
}

/** One line per pull, its copies folded together: what came in, and its own Undo. */
export function AutoPullRows({ groups, onUndo }: AutoPullRowsProps) {
  return (
    <ul className="-mx-1 flex flex-col">
      {groups.map((group) => (
        <li key={group.key} className="flex items-center gap-2 rounded-lg py-1.5 pl-2 pr-1 hover:bg-[var(--bg-hover)]">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-medium text-[var(--text-primary)]">{group.name}</div>
            <div className="truncate font-mono text-[11.5px] text-[var(--text-muted)]">
              {group.items[0].pulled.branch} · {groupCommits(group).text} · {groupMove(group)}
            </div>
          </div>
          <button type="button" className="toast-button" onClick={() => onUndo(group)}>
            Undo
          </button>
        </li>
      ))}
    </ul>
  );
}
