import { RefreshIcon, XIcon } from "../icons";
import { TOOLBAR_BTN } from "./toolbarButton";

interface ReloadButtonProps {
  loading: boolean;
  onReload: () => void;
  onStop: () => void;
}

/** Reload, which is Stop while a page loads. */
export function ReloadButton({ loading, onReload, onStop }: ReloadButtonProps) {
  const label = loading ? "Stop loading" : "Reload";
  return (
    <button type="button" className={TOOLBAR_BTN} onClick={loading ? onStop : onReload} title={label} aria-label={label}>
      {loading ? <XIcon /> : <RefreshIcon />}
    </button>
  );
}
