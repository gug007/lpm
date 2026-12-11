import { GraduationCap } from "lucide-react";
import type { SidebarNavEntry } from "../components/SidebarNavRow";
import { LESSONS_TAGLINE } from "../components/lessons/lessonsModel";
import { openLessonsView } from "../components/lessons/lessonLinks";
import { CATALOG_LESSONS } from "../lessonCatalog";
import { useAppStore } from "../store/app";

export function useLessonsNavEntry(): SidebarNavEntry {
  const active = useAppStore((s) => s.view === "lessons");
  return {
    id: "lessons",
    label: "Lessons",
    icon: <GraduationCap size={14} strokeWidth={2} />,
    active,
    onSelect: openLessonsView,
    description: `${LESSONS_TAGLINE}, in ${CATALOG_LESSONS.length} short videos.`,
  };
}
