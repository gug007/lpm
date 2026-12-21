import { useEffect, useState } from "react";
import { toast } from "../../notifications/toast";
import {
  GetSuggestedPorts,
  ListPortForwards,
} from "../../../bridge/commands";
import { EventsOn } from "../../../bridge/runtime";
import type { main } from "../../../bridge/models";
import { useAnchoredPanel } from "../../hooks/useAnchoredPanel";
import { openPortInLpm } from "../../portLinks";
import { PortForwardIcon } from "../icons";
import { PortsPopover } from "./PortsPopover";

const PANEL_WIDTH = 448;

interface PortsButtonProps {
  projectName: string;
}

export function PortsButton({ projectName }: PortsButtonProps) {
  const [showPopover, setShowPopover] = useState(false);
  const [forwards, setForwards] = useState<main.PortForward[]>([]);
  const [suggestions, setSuggestions] = useState<number[]>([]);
  const panel = useAnchoredPanel<HTMLDivElement, HTMLDivElement>({
    open: showPopover,
    onClose: () => setShowPopover(false),
    width: PANEL_WIDTH,
  });

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      try {
        const [list, pending] = await Promise.all([
          ListPortForwards(projectName),
          GetSuggestedPorts(projectName),
        ]);
        if (cancelled) return;
        setForwards(list);
        setSuggestions(pending);
      } catch {
        // Keep the last known ports; the next change event refreshes them.
      }
    };
    void refresh();
    const off = EventsOn("ports-changed", (changed: string) => {
      if (changed === projectName) void refresh();
    });
    return () => {
      cancelled = true;
      off();
    };
  }, [projectName]);

  useEffect(() => {
    const offForwarded = EventsOn(
      "port-auto-forwarded",
      (data: { project: string; remotePort: number; localPort: number }) => {
        if (data.project !== projectName) return;
        toast.success(`Auto-forwarded :${data.remotePort} → http://localhost:${data.localPort}`, {
          action: { label: "Open", onClick: () => openPortInLpm(projectName, data.localPort) },
        });
      },
    );
    const offFailed = EventsOn(
      "port-forward-failed",
      (data: { project: string; remotePort: number; error: string }) => {
        if (data.project !== projectName) return;
        toast.error(`Auto-forward :${data.remotePort} failed: ${data.error}`);
      },
    );
    return () => {
      offForwarded();
      offFailed();
    };
  }, [projectName]);

  const forwardCount = forwards.length;
  const suggestionCount = suggestions.length;
  const active = showPopover || forwardCount > 0;

  return (
    <div ref={panel.triggerRef} style={{ "--app-draggable": "no-drag" } as React.CSSProperties}>
      <button
        onClick={() => setShowPopover((v) => !v)}
        aria-label="Forwarded ports"
        className={`flex h-8 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-colors ${
          active
            ? "border-transparent bg-[var(--bg-active)] text-[var(--text-primary)]"
            : "border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        }`}
      >
        <PortForwardIcon />
        Ports
        {forwardCount > 0 && (
          <span className="ml-0.5 rounded-full bg-[var(--accent-green)]/20 px-1.5 py-0 text-[10px] text-[var(--accent-green)]">
            {forwardCount}
          </span>
        )}
        {suggestionCount > 0 && forwardCount === 0 && (
          <span className="ml-0.5 rounded-full bg-[var(--accent-blue)]/20 px-1.5 py-0 text-[10px] text-[var(--accent-blue)]">
            {suggestionCount} new
          </span>
        )}
      </button>
      {showPopover && panel.style && (
        <PortsPopover
          panelRef={panel.panelRef}
          style={panel.style}
          projectName={projectName}
          forwards={forwards}
          suggestions={suggestions}
          onClose={() => setShowPopover(false)}
        />
      )}
    </div>
  );
}
