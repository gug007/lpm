import { CATALOG_LESSONS } from "../../lessonCatalog";
import { LESSON_TOPICS } from "../../lessonTopics";
import { TODO_CHIP, TODO_CHIP_OFF, TODO_CHIP_ON } from "../todos/todoStyles";
import type { TopicFilter } from "./lessonsModel";

const CHIPS: { id: TopicFilter; label: string; count: number }[] = [
  { id: "all", label: "All", count: CATALOG_LESSONS.length },
  ...LESSON_TOPICS.map((t) => ({
    id: t.id,
    label: t.short,
    count: CATALOG_LESSONS.filter((l) => l.topic === t.id).length,
  })),
];

export function LessonTopicFilter({
  value,
  onChange,
}: {
  value: TopicFilter;
  onChange: (topic: TopicFilter) => void;
}) {
  return (
    <div role="group" aria-label="Topics" className="flex flex-wrap gap-1.5">
      {CHIPS.map((chip) => {
        const on = chip.id === value;
        return (
          <button
            key={chip.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(chip.id)}
            className={`${TODO_CHIP} ${on ? TODO_CHIP_ON : TODO_CHIP_OFF}`}
          >
            {chip.label}
            <span className="font-normal tabular-nums opacity-85">{chip.count}</span>
          </button>
        );
      })}
    </div>
  );
}
