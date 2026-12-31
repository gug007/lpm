import { Mic, Pencil, Wand2 } from "lucide-react";
import { DICTATION_AVAILABLE } from "../../hooks/useVoiceDictation";
import { useTalkStore } from "../../store/talk";
import { TALK_QUIET_ACTION } from "./talkStyles";

// The sentence the plan is made from, as it was heard or typed, and the
// changes said to it since; while a change is made, or when it couldn't be,
// only what was said as the change. Edit takes it back to the field and Say again
// records a new one, either giving up a plan still on its way; Change keeps
// the plan and asks what to change. Once the plan runs it's only shown.
export function TalkHeard({ fixed }: { fixed: boolean }) {
  const text = useTalkStore((s) => s.text);
  const changing = useTalkStore((s) => s.base !== null);
  const changes = useTalkStore((s) => s.changes);
  const canChange = useTalkStore((s) => s.phase === "plan");
  const { askAgain, sayAgain, sayChange } = useTalkStore.getState();
  return (
    <div className="flex items-start gap-1 rounded-lg bg-[var(--bg-primary)] py-1.5 pl-3 pr-1.5">
      <div className="min-w-0 flex-1 py-0.5">
        <p className="whitespace-pre-wrap break-words text-[13px] leading-5 text-[var(--text-primary)]">
          {changing && <span className="text-[var(--text-muted)]">Change: </span>}“{text}”
        </p>
        {!changing &&
          changes.map((change, i) => (
            <p key={i} className="whitespace-pre-wrap break-words text-xs leading-5 text-[var(--text-secondary)]">
              <span className="text-[var(--text-muted)]">Changed: </span>“{change}”
            </p>
          ))}
      </div>
      {!fixed && (
        <>
          {canChange && (
            <button type="button" onClick={sayChange} className={`${TALK_QUIET_ACTION} mt-0.5`}>
              <Wand2 size={11} aria-hidden className="text-[var(--text-muted)]" />
              Change
            </button>
          )}
          <button type="button" onClick={askAgain} className={`${TALK_QUIET_ACTION} mt-0.5`}>
            <Pencil size={11} aria-hidden className="text-[var(--text-muted)]" />
            Edit
          </button>
          {DICTATION_AVAILABLE && (
            <button type="button" onClick={sayAgain} className={`${TALK_QUIET_ACTION} mt-0.5`}>
              <Mic size={11} aria-hidden className="text-[var(--text-muted)]" />
              Say again
            </button>
          )}
        </>
      )}
    </div>
  );
}
