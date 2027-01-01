import type { ITheme } from "@xterm/xterm";
import { InteractivePane, type InteractivePaneHandle } from "./InteractivePane";
import type { PageOpeners } from "./terminal/terminalLinks";
import { TerminalHandoffPlaceholder } from "./TerminalHandoffPlaceholder";
import { useIsControlled, useControlOwner } from "../store/terminalControl";

// One interactive terminal tab. A terminal is live-rendered and controllable in
// exactly one surface at a time; when another window/phone owns it this shows a
// "take control" placeholder instead. The InteractivePane stays MOUNTED but
// display:none behind the placeholder so this window keeps draining the PTY and
// serving mirror snapshots (it's still the PTY owner / a presenter) without
// grabbing focus, driving the shared size, or showing a mis-fitted copy. A tab
// `covered` by its Conversation view stays mounted the same way, and neither
// holds control nor offers to take it: the chat draws no terminal.
export function InteractiveTab({
  terminalId,
  visible,
  covered = false,
  fontSize,
  themeOverride,
  cwd,
  sshRoot,
  pages,
  finding,
  paneRef,
}: {
  terminalId: string;
  visible: boolean;
  covered?: boolean;
  fontSize: number;
  themeOverride: ITheme | null;
  cwd: string;
  sshRoot: string;
  pages: PageOpeners;
  finding?: boolean;
  paneRef: (el: InteractivePaneHandle | null) => void;
}) {
  const controlled = useIsControlled(terminalId);
  const owner = useControlOwner(terminalId);
  return (
    <>
      {!controlled && !covered && (
        <TerminalHandoffPlaceholder
          terminalId={terminalId}
          ownerLabel={owner?.label ?? "another window"}
        />
      )}
      <div className={controlled && !covered ? "contents" : "hidden"}>
        <InteractivePane
          ref={paneRef}
          terminalId={terminalId}
          visible={visible}
          covered={covered}
          fontSize={fontSize}
          themeOverride={themeOverride}
          cwd={cwd}
          sshRoot={sshRoot}
          pages={pages}
          finding={finding}
        />
      </div>
    </>
  );
}
