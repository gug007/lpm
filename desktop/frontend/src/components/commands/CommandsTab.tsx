import { useCallback, useEffect, useMemo, useState } from "react";
import { useCommandsOpen } from "../../store/commandsOpen";
import { McpServersView } from "../mcp/McpServersView";
import { CommandsView, type CommandsViewProps } from "./CommandsView";
import { SkillUpdatesContext } from "./skillUpdatesContext";
import { loadSkillsTabView, saveSkillsTabView, SkillsTabViewContext, type SkillsTabView } from "./skillsTabView";
import { useSkillUpdates } from "./useSkillUpdates";

// The Skills tab: its skills, or the MCP servers the agents start. Each view
// stays mounted once shown, so an unsaved edit survives switching away.
export function CommandsTab(props: CommandsViewProps) {
  const updates = useSkillUpdates(props.projectName, props.visible);
  const [view, setViewState] = useState<SkillsTabView>(loadSkillsTabView);
  const [mcpShown, setMcpShown] = useState(view === "mcp");
  const setView = useCallback((next: SkillsTabView) => {
    setViewState(next);
    saveSkillsTabView(next);
    if (next === "mcp") setMcpShown(true);
  }, []);
  const tab = useMemo(() => ({ view, setView }), [view, setView]);
  const asked = useCommandsOpen((s) => (s.view?.project === props.projectName ? s.view.seq : null));
  useEffect(() => {
    if (asked === null) return;
    const next = useCommandsOpen.getState().take("view", props.projectName);
    if (next) setView(next);
  }, [asked, props.projectName, setView]);
  const skills = view === "skills";
  return (
    <SkillsTabViewContext.Provider value={tab}>
      <SkillUpdatesContext.Provider value={updates}>
        <div className={skills ? "contents" : "hidden"}>
          <CommandsView {...props} visible={props.visible && skills} focused={props.focused && skills} />
        </div>
      </SkillUpdatesContext.Provider>
      {mcpShown && (
        <div className={skills ? "hidden" : "contents"}>
          <McpServersView
            projectName={props.projectName}
            projectLabel={props.projectLabel}
            visible={props.visible && !skills}
          />
        </div>
      )}
    </SkillsTabViewContext.Provider>
  );
}
