import { useRef, useState } from "react";
import { AudioLines, Plus } from "lucide-react";
import { useAutoGrowTextarea } from "../../hooks/useAutoGrowTextarea";
import { isImeComposing } from "../../imeComposing";
import { toast } from "../../notifications/toast";
import { useTalkStore } from "../../store/talk";
import { addTodo } from "../../store/todos";
import { errorText } from "../../todoRun";
import { AnchoredSelect } from "../ui/AnchoredSelect";
import { ICON_ACTION } from "../ui/buttons";
import { Tooltip } from "../ui/Tooltip";
import type { TodoProjectOption } from "./useTodoProjects";

interface TodoAddRowProps {
  // The project a new to-do is for; "" files it in the Inbox.
  project: string;
  // Offers a project picker beside the field, named by `projectLabel`;
  // without it every to-do goes to `project`.
  picker?: { projects: TodoProjectOption[]; projectLabel: (name: string) => string };
  placeholder: string;
}

// Type a to-do and press Return. The first line is its title; ⇧Return starts a
// new line for the rest of the prompt. Talk takes one by voice instead.
export function TodoAddRow({ project, picker, placeholder }: TodoAddRowProps) {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState(project);
  const [saving, setSaving] = useState(false);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  useAutoGrowTextarea(fieldRef, text, 140);
  const target = picker ? picked : project;

  const save = async () => {
    if (!text.trim() || saving) return;
    setSaving(true);
    try {
      await addTodo(target, text);
      setText("");
    } catch (e) {
      toast.error(`Couldn't add the to-do: ${errorText(e)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] px-2.5 py-1.5 focus-within:border-[var(--text-muted)]">
      <Plus size={14} className="mt-[5px] shrink-0 text-[var(--text-muted)]" aria-hidden />
      <textarea
        ref={fieldRef}
        value={text}
        rows={1}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !isImeComposing(e)) {
            e.preventDefault();
            void save();
          }
        }}
        placeholder={placeholder}
        aria-label="New to-do"
        className="min-w-0 flex-1 resize-none bg-transparent py-0.5 text-[13px] leading-5 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
      />
      {picker && (
        <AnchoredSelect
          value={picked}
          options={["", ...picker.projects.map((p) => p.name)]}
          onChange={setPicked}
          label={picker.projectLabel}
          ariaLabel="Project for the new to-do"
          triggerClassName="w-40 shrink-0"
        />
      )}
      <Tooltip content="Say it with Talk" triggerClassName="inline-flex shrink-0">
        <button type="button" onClick={() => useTalkStore.getState().open()} aria-label="Say it with Talk" className={ICON_ACTION}>
          <AudioLines size={14} />
        </button>
      </Tooltip>
    </div>
  );
}
