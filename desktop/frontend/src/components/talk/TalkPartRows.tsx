import { X } from "lucide-react";
import { useTalkStore } from "../../store/talk";
import type { TalkPlan } from "../../talk/plan";
import { TalkPlanRows } from "./TalkPlanRows";
import { TALK_ICON_BUTTON } from "./talkStyles";

const VERB: Record<TalkPlan["kind"], string> = {
  agent: "New agent",
  send: "Message",
  steps: "Services",
  todo: "To-do",
  parts: "",
};

// A plan of several: each part's rows in the order they run, "then" between
// them, and any part can be dropped before it runs.
export function TalkPartRows({ plan, onPicked }: { plan: TalkPlan; onPicked: () => void }) {
  const running = useTalkStore((s) => s.phase === "running");
  const { removePart } = useTalkStore.getState();
  const parts = plan.parts ?? [];

  return (
    <div className="flex max-h-[min(60vh,520px)] flex-col gap-2 overflow-y-auto">
      {parts.map((part, i) => (
        <div key={i} className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--text-muted)]">
            <span>{i === 0 ? VERB[part.kind] : `Then · ${VERB[part.kind]}`}</span>
            <span aria-hidden className="h-px flex-1 bg-[var(--border)]" />
            {!running && (
              <button
                type="button"
                aria-label={`Drop part ${i + 1}`}
                title="Drop this part"
                onClick={() => {
                  removePart(i);
                  onPicked();
                }}
                className={TALK_ICON_BUTTON}
              >
                <X size={11} />
              </button>
            )}
          </div>
          <TalkPlanRows plan={part} part={i} candidates={part.candidates ?? []} onPicked={onPicked} />
        </div>
      ))}
    </div>
  );
}
