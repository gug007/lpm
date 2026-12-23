import { LESSON_CHAPTERS } from "@/lib/youtube-chapters";
import type { YouTubeLessonId } from "@/lib/youtube-lessons";

type LessonStep = {
  title: string;
  lesson: YouTubeLessonId;
  // A frame from the lesson itself, for its posters and cards: the
  // YouTube thumbnails are all the same title card, so they can't tell the
  // lessons apart and show no app.
  thumbnail: string;
  seconds: number;
  // What a link calls the video, for the ones that show all of lpm.
  kind?: string;
};

// The overview leads: a newcomer wants the whole loop before the how-tos.
const STEPS: Omit<LessonStep, "seconds">[] = [
  {
    title: "The full lpm tutorial",
    lesson: "lpm-full-tutorial",
    thumbnail: "/lessons/lpm-full-tutorial.jpg",
    kind: "8-minute tutorial",
  },
  {
    title: "lpm in 3 minutes",
    lesson: "lpm-in-3-minutes",
    thumbnail: "/lessons/lpm-in-3-minutes.jpg",
    kind: "3-minute tour",
  },
  {
    title: "Add a project",
    lesson: "add-project",
    thumbnail: "/lessons/add-project.jpg",
  },
  {
    title: "Start a project",
    lesson: "start-project",
    thumbnail: "/lessons/start-project.jpg",
  },
  {
    title: "Add an action",
    lesson: "add-action",
    thumbnail: "/lessons/add-action.jpg",
  },
  {
    title: "Switch between profiles",
    lesson: "switch-profiles",
    thumbnail: "/lessons/switch-profiles.jpg",
  },
  {
    title: "Run Claude Code and Codex in parallel",
    lesson: "parallel-agents",
    thumbnail: "/lessons/parallel-agents.jpg",
  },
];

// Lengths come from the chapter list, which follows each video's YouTube page.
const LESSON_STEPS: LessonStep[] = STEPS.map((step) => ({
  ...step,
  seconds: LESSON_CHAPTERS[step.lesson].seconds,
}));

// The full tutorial, which leads the series.
export const OVERVIEW_LESSON = LESSON_STEPS[0];

const lessonStep = (lesson: YouTubeLessonId) =>
  LESSON_STEPS.find((s) => s.lesson === lesson);

export function watchLabel(lesson: YouTubeLessonId): string {
  return `Watch the ${lessonStep(lesson)?.kind ?? "video"}`;
}

export function formatLength(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// A lesson's own frame for a player that stands in for something else, such
// as the demo on a phone. Lessons without a frame keep YouTube's thumbnail.
export function lessonPoster(lesson: YouTubeLessonId) {
  const step = lessonStep(lesson);
  if (!step) return undefined;
  const kind = step.kind ?? "Lesson";
  const length = formatLength(step.seconds);
  return {
    src: step.thumbnail,
    label: `${kind} · ${length}`,
    title: step.title,
    kind,
    length,
  };
}
