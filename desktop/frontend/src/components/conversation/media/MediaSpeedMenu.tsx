import { useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useOverlay } from "../../../store/overlay";
import { pickVideoSpeed, useVideoPlayerStore, VIDEO_SPEEDS } from "../../../store/videoPlayer";
import { ContextMenuShell } from "../../ui/ContextMenuShell";
import { MenuCheck } from "../../ui/MenuCheck";

// Dark on any theme, as the player is.
const DARK = {
  "--bg-primary": "rgba(20,20,20,0.94)",
  "--border": "transparent",
  "--text-primary": "#fff",
} as CSSProperties;

// How fast the video plays, picked from a menu over its button.
export function MediaSpeedMenu({
  open,
  onOpen,
  className,
}: {
  open: boolean;
  onOpen: (open: boolean) => void;
  className: string;
}) {
  const speed = useVideoPlayerStore((s) => s.speed);
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  useOverlay(open);
  const close = () => {
    onOpen(false);
    button?.focus({ preventScroll: true });
  };
  return (
    <>
      <button
        ref={setButton}
        type="button"
        aria-label={`Speed, ${speed}×`}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Speed"
        onClick={() => onOpen(!open)}
        className={`${className} px-2 font-semibold tabular-nums ${open ? "bg-white/20" : ""}`}
      >
        {speed}×
      </button>
      {open &&
        button &&
        createPortal(
          <div style={DARK}>
            <ContextMenuShell anchor={button} side="top" minWidth={92} onClose={close}>
              <div role="menu" aria-label="Speed" className="px-1 text-[12px] text-white">
                {VIDEO_SPEEDS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="menuitemradio"
                    aria-checked={s === speed}
                    onClick={() => {
                      pickVideoSpeed(s);
                      close();
                    }}
                    className={`flex h-7 w-full items-center justify-between rounded-md px-2 tabular-nums outline-none hover:bg-white/15 focus-visible:bg-white/15 ${
                      s === speed ? "bg-white/15 font-semibold" : ""
                    }`}
                  >
                    {s}×
                    <MenuCheck on={s === speed} />
                  </button>
                ))}
              </div>
            </ContextMenuShell>
          </div>,
          document.body,
        )}
    </>
  );
}
