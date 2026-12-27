import { useLayoutEffect, useRef } from "react";
import { Modal } from "./ui/Modal";
import type { TabSwitchRow } from "../tabSwitcher";
import { peerSlugOf } from "../peer/markers";
import { peerAlias, type PeerClient } from "../peer/usePeerState";
import { TabSwitcherRow } from "./TabSwitcherRow";

interface TabSwitcherProps {
  active: boolean;
  list: TabSwitchRow[];
  index: number;
  // Paired machines, to name the one a tab is on.
  peers: PeerClient[];
}

export function TabSwitcher({ active, list, index, peers }: TabSwitcherProps) {
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the highlighted row visible as Ctrl+Tab moves the selection.
  useLayoutEffect(() => {
    const row = listRef.current?.children[index] as HTMLElement | undefined;
    row?.scrollIntoView({ block: "nearest" });
  }, [active, index]);

  return (
    <Modal
      open={active}
      onClose={() => {}}
      backdrop={false}
      closeOnEscape={false}
      autoFocus={false}
      zIndexClassName="z-[70]"
    >
      <div className="switcher-in w-[min(380px,86vw)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] p-2 shadow-2xl">
        <div className="px-2 pb-1.5 pt-1 text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
          Switch tab
        </div>
        <div ref={listRef} className="flex max-h-[60vh] flex-col gap-0.5 overflow-y-auto">
          {list.map((visit, i) => {
            const slug = peerSlugOf(visit.project);
            return (
              <TabSwitcherRow
                key={`${visit.project}\u0000${visit.key}`}
                visit={visit}
                selected={i === index}
                computer={slug ? peerAlias(peers, slug) : undefined}
              />
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
