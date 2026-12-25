import { Plug } from "lucide-react";
import { useNarrowTab } from "../commands/narrowTab";
import { SkillsViewSwitch } from "../commands/SkillsViewSwitch";

// The MCP servers view's title row, switching back to the tab's skills.
export function McpServersHeader() {
  const narrow = useNarrowTab();
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-[var(--border)] px-4 py-2.5">
      <Plug size={15} className="text-[var(--accent-cyan)]" />
      <SkillsViewSwitch />
      <p className="min-w-0 flex-1 truncate text-[11.5px] text-[var(--text-muted)]">
        {!narrow && "Tools your agents start. Claude Code and Codex read them from their own settings."}
      </p>
    </div>
  );
}
