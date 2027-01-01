"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { FilterField } from "@/components/filter-field";
import { queryWords } from "@/components/search/query-words";
import { findLessons } from "./find-lessons";
import { LessonTopicSection } from "./lesson-topic-section";
import { LESSON_IDS } from "./lesson-topics";
import { TopicNav } from "./topic-nav";

export function LessonsBrowser() {
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query.trim());
  const words = useMemo(() => queryWords(search), [search]);
  const topics = useMemo(() => findLessons(words), [words]);
  const hiddenTarget = useRef<string | null>(null);
  const count = topics.reduce((sum, { lessons }) => sum + lessons.length, 0);

  // A link to a lesson or topic the search has hidden brings them all back.
  useEffect(() => {
    const showTarget = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id || document.getElementById(id)) return;
      hiddenTarget.current = id;
      setQuery("");
    };
    window.addEventListener("hashchange", showTarget);
    return () => window.removeEventListener("hashchange", showTarget);
  }, []);

  useEffect(() => {
    if (!hiddenTarget.current) return;
    document.getElementById(hiddenTarget.current)?.scrollIntoView();
    hiddenTarget.current = null;
  }, [topics]);

  return (
    <>
      <div className="px-6 pb-10">
        <FilterField
          label="Search lessons"
          placeholder={`Search ${LESSON_IDS.length} lessons and their chapters`}
          value={query}
          onValue={setQuery}
          className="mx-auto mb-[18px] max-w-xl"
        />
        <TopicNav topics={topics} />
        <div
          className={
            words.length === 0
              ? undefined
              : `flex flex-wrap items-center justify-center gap-x-2 text-sm text-gray-500 dark:text-gray-400 ${
                  count
                    ? "mt-2"
                    : "mx-auto max-w-xl rounded-2xl border border-dashed border-gray-300 px-6 py-8 dark:border-gray-700"
                }`
          }
        >
          <p role="status" className="min-w-0 [overflow-wrap:anywhere]">
            {words.length > 0 &&
              (count
                ? `${count} ${count === 1 ? "lesson matches" : "lessons match"} “${search}”`
                : `No lesson matches “${search}”.`)}
          </p>
          {words.length > 0 && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="min-h-11 cursor-pointer px-1 font-medium text-gray-700 underline decoration-gray-300 underline-offset-4 transition-colors hover:text-gray-900 dark:text-gray-300 dark:decoration-gray-600 dark:hover:text-white"
            >
              Clear
            </button>
          )}
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-6 pb-8">
        {topics.map((topic) => (
          <LessonTopicSection key={topic.id} topic={topic} words={words} />
        ))}
      </div>
    </>
  );
}
