import { Check } from "lucide-react";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import type { TodoProjectOption } from "./useTodoProjects";

interface TodoProjectItemsProps {
  projects: TodoProjectOption[];
  projectLabel: (name: string) => string;
  // Where it is now; null for several to-dos that aren't all in one place.
  current: string | null;
  onPick: (project: string) => void;
}

// The Inbox and every project, as the rows of a menu.
export function TodoProjectItems({ projects, projectLabel, current, onPick }: TodoProjectItemsProps) {
  return ["", ...projects.map((p) => p.name)].map((name) => (
    <ContextMenuItem
      key={name}
      label={projectLabel(name)}
      checked={name === current}
      trailing={name === current ? <Check size={12} /> : undefined}
      onClick={() => onPick(name)}
    />
  ));
}
