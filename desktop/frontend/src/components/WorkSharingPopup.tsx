import { useState, type CSSProperties, type RefObject } from "react";
import type { PanelStyle } from "../hooks/useAnchoredPanel";
import { useDismissOnEscape } from "../hooks/useDismissOnEscape";
import type { WorkHistoryControls } from "../hooks/useWorkHistory";
import type { WorkSharingControls } from "../hooks/useWorkSharing";
import type { ShownRun } from "../workSharing";
import { WorkSharingMenu } from "./WorkSharingMenu";
import { WorkSharingOutput } from "./WorkSharingOutput";

const GAP = 8;
const MIN_OUTPUT_HEIGHT = 360;

// Right of the menu, or left of it, or over it in a window too narrow for both.
export function besideMenu(left: number, width: number, windowWidth: number): CSSProperties {
  if (left + 2 * (width + GAP) <= windowWidth) return { left: width + GAP };
  if (left >= width + 2 * GAP) return { right: width + GAP };
  return { left: 0 };
}

// The menu, which stays where it is, and the output of the command picked in it.
export function WorkSharingPopup({
  projectName,
  controls,
  past,
  style,
  panelRef,
  onClose,
}: {
  projectName: string;
  controls: WorkSharingControls;
  past: WorkHistoryControls;
  style: PanelStyle;
  panelRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
}) {
  const [shown, setShown] = useState<ShownRun | null>(null);
  useDismissOnEscape(true, () => (shown ? setShown(null) : onClose()));
  const { left, width, maxHeight = window.innerHeight } = style;
  return (
    <div ref={panelRef} style={style} className="z-50">
      <WorkSharingMenu
        controls={controls}
        past={past}
        shown={shown?.id ?? null}
        onShow={(run) => setShown(shown?.id === run.id ? null : run)}
      />
      {shown && (
        <div
          className="absolute h-full"
          style={{
            ...besideMenu(left, width, window.innerWidth),
            [style.top === undefined ? "bottom" : "top"]: 0,
            width,
            maxHeight,
            minHeight: Math.min(MIN_OUTPUT_HEIGHT, maxHeight),
          }}
        >
          <WorkSharingOutput
            key={shown.id}
            projectName={projectName}
            shown={shown}
            computers={controls.work.computers}
            readAt={controls.readAt}
            onClose={() => setShown(null)}
          />
        </div>
      )}
    </div>
  );
}
