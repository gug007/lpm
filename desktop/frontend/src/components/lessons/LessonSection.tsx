import type { CatalogLesson } from "../../lessonCatalog";
import { LessonCard } from "./LessonCard";

export function LessonSection({
  title,
  description,
  lessons,
  newIds,
}: {
  title: string;
  description?: string;
  lessons: readonly CatalogLesson[];
  newIds: ReadonlySet<string>;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">{title}</h2>
        {description && <p className="text-[12px] text-[var(--text-muted)]">{description}</p>}
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(176px,1fr))] gap-x-4 gap-y-5">
        {lessons.map((lesson) => (
          <LessonCard key={lesson.id} lesson={lesson} isNew={newIds.has(lesson.id)} />
        ))}
      </div>
    </section>
  );
}
