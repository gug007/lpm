import { catalogLesson } from "../lessonCatalog";
import type { AppTip } from "./appTips";
import { renderSegments } from "./KeyCombo";
import { FooterCard } from "./lessons/FooterCard";
import { TipLessonRow } from "./lessons/TipLessonRow";

export function AppTipText({ tip }: { tip: AppTip }) {
  const lesson = tip.lesson ? catalogLesson(tip.lesson) : undefined;
  return (
    <FooterCard lesson={lesson && <TipLessonRow lesson={lesson} />}>
      <span className="flex items-center gap-1 whitespace-nowrap text-[12px] text-[var(--composer-fg-muted)]">
        {renderSegments(tip.segments)}
      </span>
    </FooterCard>
  );
}
