import type { McpGroup } from "../../mcpServers";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Switch } from "../ui/Switch";
import type { McpDraft } from "./mcpDraft";

interface McpPlaceFieldProps {
  draft: McpDraft;
  hasProject: boolean;
  projectLabel: string;
  onChange: (patch: Partial<McpDraft>) => void;
}

// Where the server is kept: with this project (shared through its files, or
// just for this person in Claude Code), or for every project.
export function McpPlaceField({ draft, hasProject, projectLabel, onChange }: McpPlaceFieldProps) {
  const options = [
    {
      value: "project" as McpGroup,
      label: "This project",
      disabled: !hasProject,
      tooltip: hasProject ? projectLabel : "Open a project to add a server to it",
    },
    { value: "global" as McpGroup, label: "All projects" },
  ];
  return (
    <div className="flex flex-col gap-1.5">
      <span id="mcp-place-label" className="text-[11.5px] font-medium text-[var(--text-muted)]">
        Where
      </span>
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl
          value={draft.group}
          options={options}
          onChange={(group) => onChange({ group })}
          ariaLabel="Where it's kept"
        />
        {draft.group === "project" && (
          <button
            type="button"
            role="switch"
            aria-checked={draft.private}
            onClick={() => onChange({ private: !draft.private })}
            className="flex items-center gap-2 rounded-md px-1 py-0.5 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <Switch checked={draft.private} />
            Just for me
          </button>
        )}
      </div>
      {draft.group === "project" && (
        <p className="text-[11.5px] leading-relaxed text-[var(--text-muted)]">
          {draft.private
            ? "Kept in your own Claude Code settings for this folder, never in the project's files."
            : "Kept in the project's files, which are usually committed: everyone who clones it gets it."}
        </p>
      )}
    </div>
  );
}
