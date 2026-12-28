import { SegmentedControl } from "./ui/SegmentedControl";

type TaskSplit = "same" | "each";

interface CopyTasksHeaderProps {
  each: boolean;
  onEach: (each: boolean) => void;
  // While an image is still being saved into a task.
  disabled: boolean;
}

// Whether every copy gets one prompt or each its own.
export function CopyTasksHeader({ each, onEach, disabled }: CopyTasksHeaderProps) {
  const value: TaskSplit = each ? "each" : "same";
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[13px] font-medium text-[var(--text-primary)]">Task</span>
      <SegmentedControl<TaskSplit>
        ariaLabel="Task"
        value={value}
        options={[
          { value: "same", label: "Same task", disabled },
          { value: "each", label: "One each", disabled },
        ]}
        onChange={(next) => next !== value && onEach(next === "each")}
      />
    </div>
  );
}
