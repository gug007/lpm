import { useMemo } from "react";
import { openCount, todoProjects, type Todo, type TodoScope } from "../../todos";
import { TODO_CHIP, TODO_CHIP_OFF, TODO_CHIP_ON } from "./todoStyles";

interface TodoChipsProps {
  todos: Todo[];
  scope: TodoScope;
  onScope: (scope: TodoScope) => void;
  // Project names in sidebar order, which the chips follow.
  projectOrder: string[];
  projectLabel: (name: string) => string;
}

const same = (a: TodoScope, b: TodoScope) =>
  a.kind === b.kind && (a.kind !== "project" || (b.kind === "project" && a.name === b.name));

const INBOX_SCOPE: TodoScope = { kind: "inbox" };

// All, the Inbox, and each project with open to-dos, with how many each holds.
export function TodoChips({ todos, scope, onScope, projectOrder, projectLabel }: TodoChipsProps) {
  const chips = useMemo(() => {
    const inbox = openCount(todos, INBOX_SCOPE);
    const list: { scope: TodoScope; label: string; count: number }[] = [
      { scope: { kind: "all" }, label: "All", count: openCount(todos) },
      ...(inbox > 0 || same(scope, INBOX_SCOPE) ? [{ scope: INBOX_SCOPE, label: "Inbox", count: inbox }] : []),
      ...todoProjects(todos, projectOrder).map((name) => {
        const project: TodoScope = { kind: "project", name };
        return { scope: project, label: projectLabel(name), count: openCount(todos, project) };
      }),
    ];
    if (scope.kind === "project" && !list.some((c) => same(c.scope, scope))) {
      list.push({ scope, label: projectLabel(scope.name), count: 0 });
    }
    return list;
  }, [todos, scope, projectOrder, projectLabel]);

  return (
    <div role="tablist" aria-label="Which to-dos" className="flex flex-wrap gap-1.5">
      {chips.map((chip) => {
        const on = same(chip.scope, scope);
        return (
          <button
            key={chip.scope.kind === "project" ? `p:${chip.scope.name}` : chip.scope.kind}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onScope(chip.scope)}
            className={`${TODO_CHIP} ${on ? TODO_CHIP_ON : TODO_CHIP_OFF}`}
          >
            <span className="max-w-[12rem] truncate">{chip.label}</span>
            <span className="font-normal tabular-nums opacity-85">{chip.count}</span>
          </button>
        );
      })}
    </div>
  );
}
