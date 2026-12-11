import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { CATALOG_LESSONS } from "../../lessonCatalog";
import { GLOBAL_COLUMN, GLOBAL_SCROLL, GlobalPageHeader } from "../GlobalPageHeader";
import { LessonSection } from "./LessonSection";
import { LessonTopicFilter } from "./LessonTopicFilter";
import { LESSONS_SUMMARY, LESSONS_TAGLINE, isNewLesson, lessonGroups, type TopicFilter } from "./lessonsModel";

export function LessonsView() {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<TopicFilter>("all");
  const fresh = useMemo(() => {
    const now = new Date();
    return CATALOG_LESSONS.filter((lesson) => isNewLesson(lesson.published, now));
  }, []);
  const freshIds = useMemo(() => new Set(fresh.map((lesson) => lesson.id)), [fresh]);
  const groups = useMemo(() => lessonGroups(CATALOG_LESSONS, topic, query), [topic, query]);
  const browsing = topic === "all" && query.trim() === "";

  const showAll = () => {
    setQuery("");
    setTopic("all");
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <GlobalPageHeader
        title="Lessons"
        description={
          <>
            <span className="text-[var(--text-secondary)]">{LESSONS_TAGLINE}.</span> {LESSONS_SUMMARY}.
            Each one opens on YouTube.
          </>
        }
        actions={
          <label className="flex h-8 w-52 items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] px-2 text-[12px] focus-within:border-[var(--text-muted)]">
            <Search size={13} className="shrink-0 text-[var(--text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && query) {
                  e.stopPropagation();
                  setQuery("");
                }
              }}
              placeholder="Search lessons"
              aria-label="Search lessons"
              className="min-w-0 flex-1 bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </label>
        }
      />

      <div className={`mt-5 pb-8 ${GLOBAL_SCROLL}`}>
        <div className={`${GLOBAL_COLUMN} flex flex-col gap-8`}>
          <LessonTopicFilter value={topic} onChange={setTopic} />
          {browsing && fresh.length > 0 && <LessonSection title="New this week" lessons={fresh} newIds={freshIds} />}
          {groups.map((group) => (
            <LessonSection
              key={group.topic.id}
              title={group.topic.title}
              description={group.topic.description}
              lessons={group.lessons}
              newIds={freshIds}
            />
          ))}
          {groups.length === 0 && (
            <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">
              No lesson matches “{query.trim()}”.{" "}
              <button
                type="button"
                onClick={showAll}
                className="text-[var(--text-primary)] underline underline-offset-2 hover:text-[var(--accent-violet)]"
              >
                Show all lessons
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
