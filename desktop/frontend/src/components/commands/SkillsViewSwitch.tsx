import { SegmentedControl } from "../ui/SegmentedControl";
import { useSkillsTabView, type SkillsTabView } from "./skillsTabView";

const OPTIONS = [
  { value: "skills", label: "Skills" },
  { value: "mcp", label: "MCP servers" },
] as const satisfies readonly { value: SkillsTabView; label: string }[];

// The Skills tab's title, as the switch between its skills and MCP servers.
// Outside the tab it's the plain title.
export function SkillsViewSwitch() {
  const tab = useSkillsTabView();
  if (!tab) return <p className="text-[13px] font-semibold text-[var(--text-primary)]">Skills</p>;
  return (
    <SegmentedControl
      value={tab.view}
      options={OPTIONS}
      onChange={tab.setView}
      variant="subtle"
      ariaLabel="Show skills or MCP servers"
      className="w-fit"
    />
  );
}
