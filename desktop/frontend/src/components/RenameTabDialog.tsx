import { useAppStore } from "../store/app";
import { useTabRename } from "../store/tabRename";
import { RenameModal } from "./RenameModal";

/** The tab menu's Rename tab box, asked for where the tab isn't on screen: an
 *  agent's sidebar row or its board card. */
export function RenameTabDialog() {
  const tab = useTabRename((s) => s.tab);
  const close = useTabRename((s) => s.close);
  return (
    <RenameModal
      open={tab !== null}
      title="Rename tab"
      withEmoji={tab?.emoji !== undefined}
      initialValue={tab?.name ?? ""}
      initialEmoji={tab?.emoji ?? ""}
      onClose={close}
      onSubmit={(name, emoji) => {
        if (tab) useAppStore.getState().triggerRemoteTerminalOp(tab.project, "rename", tab.terminalId, name, [], emoji);
      }}
    />
  );
}
