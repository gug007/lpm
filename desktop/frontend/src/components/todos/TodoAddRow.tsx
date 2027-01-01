import { useEffect, useMemo, useState } from "react";
import { AudioLines, Folder, Inbox } from "lucide-react";
import type { ComposerTokenMenu } from "../../hooks/useComposerTokenMenu";
import { rankMentions, type MentionItem } from "../../mentions";
import { plural } from "../../projectArchive";
import { toast } from "../../notifications/toast";
import { promptWithImagePaths } from "../../sendToNewTab";
import { useAppStore } from "../../store/app";
import { useTalkStore } from "../../store/talk";
import { addTodo, useTodos } from "../../store/todos";
import { errorText } from "../../todoRun";
import { enterHint } from "../../shortcutHints";
import { INBOX, type Todo } from "../../todos";
import { EMPTY_COMPOSER, InputComposer, type ComposerValue } from "../InputComposer";
import { AnchoredSelect } from "../ui/AnchoredSelect";
import { BTN_PRIMARY, ICON_ACTION } from "../ui/buttons";
import { Tooltip } from "../ui/Tooltip";
import { TodoDayPicker } from "./TodoDayPicker";
import { dropTodoDraft, keepTodoDraft, keptTodoDraft } from "./todoDraft";
import { PLAIN_PICKER_CLASS } from "./todoPickerClass";
import type { TodoProjectOption } from "./useTodoProjects";

interface TodoAddRowProps {
  // The project a new to-do is for; "" files it in the Inbox.
  project: string;
  // Lets "@" in the field, or the menu at its end, pick the project, named by
  // `projectLabel`; without it every to-do goes to `project`.
  picker?: { projects: TodoProjectOption[]; projectLabel: (name: string) => string };
  placeholder: string;
  // Bumped to move the keyboard into the field.
  focusRequest?: number;
  // What's typed is still there after leaving the page and coming back.
  keepsDraft?: boolean;
}

const MATCHES = 8;

function openCounts(items: Todo[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const t of items) if (t.status !== "done") counts.set(t.project, (counts.get(t.project) ?? 0) + 1);
  return counts;
}

// The terminal's composer field, for a to-do: type it, then Return or Add. The
// first line is its title; ⇧Return starts a new line for the rest of the
// prompt, "@" or the folder picks the project it's for, and the calendar the day
// it waits for. Talk takes one by voice instead.
export function TodoAddRow({ project, picker, placeholder, focusRequest, keepsDraft = false }: TodoAddRowProps) {
  const [kept] = useState(() => (keepsDraft ? keptTodoDraft() : null));
  const [value, setValue] = useState<ComposerValue>(kept?.value ?? EMPTY_COMPOSER);
  const [cleared, setCleared] = useState(0);
  const [picked, setPicked] = useState(kept?.project ?? project);
  const [follows, setFollows] = useState(project);
  const [nextOn, setNextOn] = useState(kept?.nextOn ?? "");
  const [dayPicks, setDayPicks] = useState(0);
  const [saving, setSaving] = useState(false);
  const items = useTodos((s) => s.items);
  const target = picker ? picked : project;
  const root = useAppStore((s) => s.projects.find((p) => p.name === target)?.root);

  if (follows !== project) {
    setFollows(project);
    setPicked(project);
  }

  useEffect(() => {
    if (keepsDraft) keepTodoDraft({ value, project: picked, nextOn });
  }, [keepsDraft, value, picked, nextOn]);

  const tokenMenu = useMemo<ComposerTokenMenu | undefined>(() => {
    if (!picker) return undefined;
    const counts = openCounts(items);
    const detail = (name: string) => {
      const n = counts.get(name) ?? 0;
      return n > 0 ? plural(n, "to-do") : undefined;
    };
    const pool: MentionItem[] = [
      ...picker.projects.map((p) => ({ kind: "project" as const, label: p.label, insert: p.name, detail: detail(p.name), tag: "" })),
      { kind: "project", label: INBOX, insert: "", detail: "Pick a project later", tag: "" },
    ];
    return { items: (q) => rankMentions(pool, q).slice(0, MATCHES), onPick: (item) => setPicked(item.insert) };
  }, [picker, items]);

  const save = async () => {
    const images = Object.fromEntries(value.images.map((i) => [i.token, i.path]));
    const text = promptWithImagePaths(value.text, images);
    if (!text.trim() || saving || value.pending) return;
    setSaving(true);
    try {
      await addTodo(target, text, nextOn);
      if (keepsDraft) dropTodoDraft();
      setNextOn("");
      setValue(EMPTY_COMPOSER);
      setCleared((n) => n + 1);
    } catch (e) {
      toast.error(`Couldn't add the to-do: ${errorText(e)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <InputComposer
      key={cleared}
      defaultValue={cleared === 0 ? kept?.value : undefined}
      tone="terminal"
      autoFocus={cleared > 0}
      focusRequest={(focusRequest ?? 0) + dayPicks}
      onChange={setValue}
      onSubmit={() => void save()}
      placeholder={placeholder}
      aiCwd={root}
      titled
      tokenMenu={tokenMenu}
      footer={
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-1">
          <TodoDayPicker
            compact
            value={nextOn}
            onChange={(day) => {
              setNextOn(day);
              setDayPicks((n) => n + 1);
            }}
            triggerClassName="shrink-0"
          />
          {picker && (
            <AnchoredSelect
              value={picked}
              options={["", ...picker.projects.map((p) => p.name)]}
              onChange={setPicked}
              label={picker.projectLabel}
              renderValue={(name) => (
                <span className="flex min-w-0 flex-1 items-center gap-1.5">
                  {name ? <Folder size={13} className="shrink-0" /> : <Inbox size={13} className="shrink-0" />}
                  <span className="truncate">{picker.projectLabel(name)}</span>
                </span>
              )}
              ariaLabel="Project for the new to-do"
              triggerClassName={`max-w-[16rem] shrink-0 ${PLAIN_PICKER_CLASS}`}
            />
          )}
          <Tooltip content="Say it with Talk" triggerClassName="inline-flex shrink-0">
            <button type="button" onClick={() => useTalkStore.getState().open()} aria-label="Say it with Talk" className={ICON_ACTION}>
              <AudioLines size={14} />
            </button>
          </Tooltip>
          <button
            type="button"
            onClick={() => void save()}
            disabled={!value.text.trim() || saving || !!value.pending}
            className={`${BTN_PRIMARY} ml-1 flex shrink-0 items-center gap-1.5`}
          >
            Add
            <span aria-hidden className="opacity-60">
              {enterHint()}
            </span>
          </button>
        </div>
      }
    />
  );
}
