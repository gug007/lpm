import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { clock } from "../mediaTime";
import { useTTSStore } from "../store/tts";
import type { ReadingSection } from "../tts/readingSections";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuShell } from "./ui/ContextMenuShell";

const INDENT_PX = 12;

// Every heading of the file being read, with how long its part takes: picking
// one goes on from there.
export function ReadingSectionMenu({
  sections,
  current,
  anchor,
  onClose,
}: {
  sections: readonly ReadingSection[];
  current: ReadingSection | null;
  anchor: HTMLElement;
  onClose: () => void;
}) {
  const length = useTTSStore((s) => s.text.length);
  const duration = useTTSStore((s) => s.duration);
  const readFrom = useTTSStore((s) => s.readFrom);
  const here = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => here.current?.scrollIntoView?.({ block: "nearest" }), []);
  const top = Math.min(...sections.map((s) => s.level));
  return createPortal(
    <ContextMenuShell anchor={anchor} side="top" minWidth={260} onClose={onClose}>
      <div className="max-h-[min(50vh,420px)] max-w-[380px] overflow-y-auto">
        {sections.map((section) => (
          <div key={section.start} ref={section === current ? here : undefined}>
            <ContextMenuItem
              label={<span style={{ paddingLeft: (section.level - top) * INDENT_PX }}>{section.name}</span>}
              trailing={
                duration > 0 && (
                  <span className="tabular-nums text-[var(--text-muted)]">
                    {clock(((section.end - section.start) / length) * duration)}
                  </span>
                )
              }
              selected={section === current}
              onClick={() => {
                onClose();
                readFrom(section.start);
              }}
            />
          </div>
        ))}
      </div>
    </ContextMenuShell>,
    document.body,
  );
}
