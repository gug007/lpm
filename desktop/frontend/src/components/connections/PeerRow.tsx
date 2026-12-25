import { Server } from "lucide-react";
import { PeerSetEnabled } from "../../../bridge/commands";
import type { PeerClient } from "../../peer/usePeerState";
import { Toggle } from "../ui/Toggle";
import { HostDiskLine } from "./HostDiskLine";
import { Row } from "./GroupedList";
import { LaptopIcon } from "./LaptopIcon";
import { RowMenu } from "./RowMenu";
import { NARROW_ROW, NARROW_ROW_ACTION } from "./narrowRow";
import { isLinuxHost } from "../../peer/platform";
import { usePeerRowActions } from "./usePeerRowActions";

// A Linux host's row: live indicator, name, status line, one action worth a
// button, the rest in a menu, and on/off. Computers in the one list use
// MachineRowShell instead, with the same actions behind it.
export function PeerRow({
  peer,
  onRemove,
  refresh,
  appVersion = "",
  onPairAgain,
}: {
  peer: PeerClient;
  onRemove: (peer: PeerClient) => void;
  refresh: () => Promise<void>;
  appVersion?: string;
  onPairAgain: () => void;
}) {
  const { name, live, status, quickAction, upkeep, rename, address, disconnect, removal, warning, dialogs } =
    usePeerRowActions({
      peer,
      onRemove,
      refresh,
      appVersion,
      onPairAgain,
    });

  return (
    <>
      <div className="@container">
        <Row className={`${NARROW_ROW} ${warning ? "items-start!" : ""}`}>
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors"
            style={{
              backgroundColor: live ? "color-mix(in srgb, var(--accent-green) 15%, transparent)" : "var(--bg-active)",
              color: live ? "var(--accent-green)" : "var(--text-muted)",
            }}
          >
            {isLinuxHost(peer) ? <Server size={16} /> : <LaptopIcon size={16} />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-[var(--text-primary)]">{name}</p>
            {status}
            <HostDiskLine slug={peer.slug} connected={peer.connected} />
          </div>
          {quickAction && <div className={`flex shrink-0 ${NARROW_ROW_ACTION}`}>{quickAction}</div>}
          <RowMenu ariaLabel={`Options for ${name}`} items={[...upkeep, rename, ...address, disconnect, ...removal]} />
          <Toggle
            enabled={peer.enabled}
            aria-label={`Connect to ${name}`}
            onChange={(v) => void PeerSetEnabled(peer.slug, v).then(refresh)}
          />
        </Row>
      </div>
      {dialogs}
    </>
  );
}
