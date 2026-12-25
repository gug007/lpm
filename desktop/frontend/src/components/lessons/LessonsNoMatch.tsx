import { LESSON_TOPICS } from "../../lessonTopics";
import type { TopicFilter } from "./lessonsModel";

const LINK = "text-[var(--text-primary)] underline underline-offset-2 hover:text-[var(--accent-violet)]";

export function LessonsNoMatch({
  query,
  topic,
  elsewhere,
  onShowOtherTopics,
  onShowAll,
}: {
  query: string;
  topic: TopicFilter;
  /** How many lessons in the other topics match. */
  elsewhere: number;
  onShowOtherTopics: () => void;
  onShowAll: () => void;
}) {
  const picked = LESSON_TOPICS.find((t) => t.id === topic);
  const words = `“${query.trim()}”`;
  return (
    <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">
      {picked && elsewhere > 0 ? (
        <>
          No lesson in {picked.short} matches {words}.{" "}
          <button type="button" onClick={onShowOtherTopics} className={LINK}>
            Show {elsewhere} in other topics
          </button>
        </>
      ) : (
        <>
          No lesson matches {words}.{" "}
          <button type="button" onClick={onShowAll} className={LINK}>
            Show all lessons
          </button>
        </>
      )}
    </p>
  );
}
