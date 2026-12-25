import { ExternalLink } from "lucide-react";
import { focusMainTerminal } from "../windowFocus";
import { GlobeIcon } from "./icons";

interface BrowserMirrorPlaceholderProps {
  projectName: string;
  tabId: string;
}

// A browser tab is backed by a single native webview keyed by the tab id, which
// only one window can own. In a mirror window we render this placeholder instead
// of a second BrowserPane so we never fight the owner over the webview's bounds
// or tear it down when the mirror closes.
export function BrowserMirrorPlaceholder({ projectName, tabId }: BrowserMirrorPlaceholderProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 bg-[var(--bg-primary)] text-[var(--text-muted)]">
      <GlobeIcon />
      <div className="text-xs">This page is open in the main window</div>
      <button
        type="button"
        onClick={() => focusMainTerminal(projectName, tabId)}
        className="mt-2 flex items-center gap-1.5 rounded-md border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
      >
        <ExternalLink size={12} />
        Show it there
      </button>
    </div>
  );
}
