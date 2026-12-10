import { useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { switchTitle, type McpServerRow as Row } from "../../mcpServers";
import { Toggle } from "../ui/Toggle";
import { McpAgentBadges } from "./McpAgentBadges";
import { McpProblemChip } from "./McpProblemChip";
import { McpServerMenu, type McpRowActions } from "./McpServerMenu";

interface McpServerRowProps {
  row: Row;
  selected: boolean;
  hasProject: boolean;
  actions: McpRowActions;
}

// One server in the list: its name and how it's reached, the agents it works
// in, the one thing wrong with it, its switch and its ⋯ menu. Click opens it.
export function McpServerRow({ row, selected, hasProject, actions }: McpServerRowProps) {
  const more = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState(false);
  return (
    <div
      data-mcp-row={row.key}
      className={`group flex items-start gap-1.5 rounded-md py-1.5 pl-2 pr-1 transition-colors ${
        selected ? "bg-[var(--bg-active)]" : "hover:bg-[var(--bg-hover)]"
      }`}
      onContextMenu={(e) => {
        e.preventDefault();
        setMenu(true);
      }}
    >
      <button
        type="button"
        onClick={() => actions.open(row)}
        aria-current={selected ? "true" : undefined}
        className="flex min-w-0 flex-1 flex-col gap-1 text-left outline-none"
      >
        <span
          className={`truncate font-mono text-[12.5px] font-medium ${
            row.on ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"
          }`}
        >
          {row.name}
        </span>
        <span className="truncate font-mono text-[11px] text-[var(--text-muted)]" title={row.detail}>
          {row.detail || "—"}
        </span>
        <span className="flex flex-wrap items-center gap-1">
          <McpAgentBadges agents={row.agents} />
          {row.problem && <McpProblemChip problem={row.problem} />}
        </span>
      </button>
      <span className="flex shrink-0 items-center gap-0.5 pt-0.5" title={switchTitle(row, hasProject)}>
        {row.everywhere && <span className="mr-1 text-[10px] text-[var(--text-muted)]">All projects</span>}
        <Toggle
          enabled={row.on}
          disabled={!row.switchable}
          onChange={(on) => actions.setOn(row, on)}
          aria-label={`${row.name}: ${switchTitle(row, hasProject)}`}
        />
        <button
          ref={more}
          type="button"
          onClick={() => setMenu((m) => !m)}
          aria-label={`More for ${row.name}`}
          aria-expanded={menu}
          className="grid h-6 w-6 place-items-center rounded text-[var(--text-muted)] opacity-0 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:opacity-100 group-hover:opacity-100 aria-expanded:opacity-100"
        >
          <MoreHorizontal size={14} />
        </button>
      </span>
      {menu && more.current && (
        <McpServerMenu row={row} anchor={more.current} actions={actions} onClose={() => setMenu(false)} />
      )}
    </div>
  );
}
