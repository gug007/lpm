import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNow } from "../hooks/useNow";
import { promptPreview } from "../sendLater/preview";
import { isQueued } from "../sendLater/queue";
import { labelWidth } from "../sendLater/labelWidth";
import { promptStatus, strongestTone } from "../sendLater/status";
import { fitLabel, layoutStrip, timeForms, type StripGroup } from "../sendLater/stripLayout";
import { buildScale } from "../sendLater/timeline";
import { shortWhenLabel } from "../sendLater/time";
import { useSendLater, type ScheduledPrompt } from "../store/sendLater";
import { SendLaterCard } from "./SendLaterCard";
import { SendLaterStripDot } from "./SendLaterStripDot";

// The prompts waiting to go into this terminal, laid along the same stretch as
// the Send later line: now at the left, tomorrow morning at the right. Each dot
// opens a card to send it now, change it or cancel it.
// `editing`: the one in the input under it, whose time shows over the input.
export function SendLaterStrip({ historyKey, editing }: { historyKey: string; editing?: string }) {
  const all = useSendLater((s) => s.items);
  const holds = useSendLater((s) => s.holds);
  const left = useSendLater((s) => s.left);
  const items = useMemo(
    () => all.filter((i) => i.historyKey === historyKey && !isQueued(i) && i.id !== editing),
    [all, historyKey, editing],
  );
  const any = items.length > 0;
  const now = useNow(any, 30_000);
  const lineRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [font, setFont] = useState("");
  const [open, setOpen] = useState<{ ids: string[]; rect: DOMRect; dot: HTMLElement } | null>(null);

  useLayoutEffect(() => {
    const el = lineRef.current;
    if (!el) return;
    const measure = () => setWidth(el.getBoundingClientRect().width);
    setFont(getComputedStyle(el).font);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [any]);

  const scale = useMemo(() => buildScale(now), [now]);
  const groups = useMemo(() => (width > 0 ? layoutStrip(items, scale, width) : []), [items, scale, width]);
  const openItems = open ? items.filter((i) => open.ids.includes(i.id)) : [];

  if (!any) return null;

  const statusOf = (item: ScheduledPrompt) => promptStatus(item, holds[item.id], now, left[item.id]);

  const labelOf = (group: StripGroup, first: boolean) => {
    const [lead] = group.items;
    const words = lead.state === "scheduled" && !group.pinned ? promptPreview(lead.text, 60) : "";
    return fitLabel(timeForms(group, first, now), words, statusOf(lead).title, group.room, (text) => labelWidth(text, font));
  };

  const titleOf = (item: ScheduledPrompt) => {
    const time = item.state === "scheduled" ? shortWhenLabel(item.dueAt, now) : statusOf(item).title;
    return `${time} · ${promptPreview(item.text, 80)}`;
  };

  return (
    <div className="flex items-center gap-2 px-3.5 pb-0.5 pt-0.5 text-[10.5px] leading-none">
      <span className="shrink-0 text-[var(--composer-fg-muted)]">Now</span>
      <div ref={lineRef} className="relative h-5 min-w-0 flex-1">
        <span aria-hidden className="absolute left-0 right-0 top-1/2 h-px bg-[var(--composer-border)]" />
        {groups.map((group, i) => {
          const ids = group.items.map((it) => it.id);
          const isOpen = open?.ids[0] === ids[0];
          return (
            <SendLaterStripDot
              key={ids.join(" ")}
              group={group}
              label={labelOf(group, i === 0)}
              tone={strongestTone(group.items.map((it) => statusOf(it).tone)) ?? "scheduled"}
              title={group.items.map(titleOf).join("\n")}
              open={isOpen}
              onClick={(dot) => setOpen(isOpen ? null : { ids, rect: dot.getBoundingClientRect(), dot })}
            />
          );
        })}
      </div>
      {open && openItems.length > 0 && (
        <SendLaterCard
          items={openItems}
          anchor={open.rect}
          fromHistoryKey={historyKey}
          now={now}
          onClose={(refocus) => {
            if (refocus && open.dot.isConnected) open.dot.focus();
            setOpen(null);
          }}
        />
      )}
    </div>
  );
}
