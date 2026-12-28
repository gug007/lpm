import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { ComposerValue } from "../composerValue";
import { isImeComposing } from "../imeComposing";
import { InputComposer } from "./InputComposer";
import { HELPER_TEXT } from "./ui/fields";

interface CopyTask {
  label: string;
  task: ComposerValue;
  // Stands in for the field of a copy that starts no agent to give a task to.
  note?: string;
}

interface CopyTaskListProps {
  tasks: CopyTask[];
  onChange: (index: number, task: ComposerValue) => void;
  // "copy" or "worktree".
  item: string;
}

const blank = ({ task, note }: CopyTask) => note === undefined && task.text.trim() === "";

// A task for every copy, numbered as the copies are above it.
export function CopyTaskList({ tasks, onChange, item }: CopyTaskListProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const [focus, setFocus] = useState({ at: -1, request: 0 });
  const goTo = (at: number) => setFocus(({ request }) => ({ at, request: request + 1 }));

  useEffect(() => {
    const first = tasks.findIndex(blank);
    if (first >= 0) goTo(first);
    listRef.current?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the list opens
  }, []);

  // Enter makes the copies, as it does in the dialog's other fields, once no
  // field below still waits for its task.
  const onKeyDownCapture = (e: KeyboardEvent, at: number) => {
    if (e.key !== "Enter" || e.shiftKey || isImeComposing(e)) return;
    const next = tasks.findIndex((t, i) => i > at && blank(t));
    if (next < 0) return;
    e.preventDefault();
    e.stopPropagation();
    goTo(next);
  };

  return (
    <>
      <ol ref={listRef} className="mt-2 scroll-mb-10 space-y-1.5">
        {tasks.map((t, i) => (
          <li key={i} className="grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-2">
            <span className="pt-[9px] text-right text-[12px] leading-snug tabular-nums text-[var(--text-muted)]">
              {i + 1}
            </span>
            {t.note === undefined ? (
              <div onKeyDownCapture={(e) => onKeyDownCapture(e, i)}>
                <InputComposer
                  tone="line"
                  defaultValue={t.task}
                  follows={t.task}
                  onChange={(task) => onChange(i, task)}
                  placeholder={`Task for ${t.label || `${item} ${i + 1}`}`}
                  focusRequest={focus.at === i ? focus.request : 0}
                />
              </div>
            ) : (
              <p className={`truncate rounded-lg border border-dashed border-[var(--border)] px-3 py-[9px] ${HELPER_TEXT}`}>
                {t.note}
              </p>
            )}
          </li>
        ))}
      </ol>
      <p className={`mt-1.5 ${HELPER_TEXT}`}>
        Each {item} gets its own task once it's ready. Leave one blank to send it nothing.
      </p>
    </>
  );
}
