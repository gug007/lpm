"use client";

import { useEffect, useRef, useState } from "react";
import { CHIP_OFF, CHIP_ON } from "@/components/chip-styles";
import { useCenteredLink } from "@/lib/use-centered-link";
import { useSectionInView } from "@/lib/use-section-in-view";
import type { LessonTopic } from "./lesson-topics";

// The topic links, which stay under the site's navigation as one slim row once
// they would scroll away. The page keeps the room they had, so nothing jumps.
export function TopicNav({ topics }: { topics: LessonTopic[] }) {
  const roomRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLUListElement>(null);
  const [room, setRoom] = useState<number | null>(null);
  const active = useSectionInView(topics.map(({ id }) => id));
  const stuck = room !== null;
  useCenteredLink(scrollerRef, stuck ? active : null);

  useEffect(() => {
    const box = roomRef.current;
    if (!box) return;
    const observer = new IntersectionObserver(
      ([{ isIntersecting, boundingClientRect: { height } }]) =>
        setRoom((was) => (isIntersecting ? null : (was ?? height))),
      // Out of view only above: below the window still counts as in it.
      { rootMargin: "-57px 0px 100000px 0px" },
    );
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  if (!topics.length) return <div ref={roomRef} />;

  return (
    <div ref={roomRef} style={stuck ? { height: room } : undefined}>
      <nav
        aria-label="Lesson topics"
        className={
          stuck
            ? "fixed inset-x-0 top-14 z-40 border-b border-gray-200 bg-white/95 backdrop-blur-lg dark:border-gray-800 dark:bg-[#111]/95"
            : undefined
        }
      >
        <ul
          ref={scrollerRef}
          className={
            stuck
              ? "flex h-13 items-center gap-2 overflow-x-auto px-6 scrollbar-none"
              : "flex flex-wrap justify-center gap-2"
          }
        >
          {topics.map(({ id, title, lessons }) => {
            const current = stuck && id === active;
            return (
              <li key={id} className={stuck ? "shrink-0 first:ml-auto last:mr-auto" : undefined}>
                <a
                  href={`#${id}`}
                  aria-current={current ? "location" : undefined}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] transition-colors ${
                    stuck ? "min-h-9 lg:min-h-8" : "min-h-9"
                  } ${current ? `font-medium ${CHIP_ON}` : CHIP_OFF}`}
                >
                  {title}
                  <span className={`tabular-nums ${current ? "opacity-60" : "text-gray-400 dark:text-gray-500"}`}>
                    {lessons.length}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
