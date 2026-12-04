import { workStatusEmoji } from "../workStatus";
import { SmileIcon } from "./icons";
import { ContextMenuSubmenu } from "./ui/ContextMenuSubmenu";
import { WorkStatusEmoji } from "./WorkStatusEmoji";
import { WorkStatusMenuItems, type WorkStatusMenuItemsProps } from "./WorkStatusMenuItems";

/** "Status ▸" in a project's menu, wearing the status it has. */
export function WorkStatusSubmenu(props: WorkStatusMenuItemsProps) {
  const currentEmoji = props.current ? workStatusEmoji(props.current) : "";
  return (
    <ContextMenuSubmenu
      label="Status"
      icon={currentEmoji ? <WorkStatusEmoji emoji={currentEmoji} /> : <SmileIcon />}
    >
      <WorkStatusMenuItems {...props} />
    </ContextMenuSubmenu>
  );
}
