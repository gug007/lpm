import { CommandsView, type CommandsViewProps } from "./CommandsView";
import { SkillUpdatesContext } from "./skillUpdatesContext";
import { useSkillUpdates } from "./useSkillUpdates";

export function CommandsTab(props: CommandsViewProps) {
  const updates = useSkillUpdates(props.projectName, props.visible);
  return (
    <SkillUpdatesContext.Provider value={updates}>
      <CommandsView {...props} />
    </SkillUpdatesContext.Provider>
  );
}
