import { catalogLesson } from "../lessonCatalog";
import { AppTipLesson } from "./AppTipLesson";
import { AppTipText } from "./AppTipText";
import { FooterCard } from "./lessons/FooterCard";
import { FooterLessonRow } from "./lessons/FooterLessonRow";
import { TipLessonRow } from "./lessons/TipLessonRow";
import type { FooterItem } from "./tipRotation";

// What a tip's card offers to watch: a lesson in the tip's place, or the one on
// the same thing as the tip.
function lessonRow(item: FooterItem) {
  if (item.kind === "lesson") return <FooterLessonRow lesson={item.lesson} />;
  const lesson = item.tip.lesson ? catalogLesson(item.tip.lesson) : undefined;
  return lesson && <TipLessonRow lesson={lesson} />;
}

/** The tip or lesson in the footer, under one card that stays up as they change. */
export function AppTipItem({ item, onNext, onHide }: { item: FooterItem; onNext: () => void; onHide: () => void }) {
  return (
    <FooterCard lesson={lessonRow(item)} onNext={onNext} onHide={onHide}>
      <span key={item.kind === "lesson" ? `lesson:${item.lesson.id}` : item.tip.id} className="app-tip-in flex items-center">
        {item.kind === "lesson" ? <AppTipLesson lesson={item.lesson} /> : <AppTipText tip={item.tip} />}
      </span>
    </FooterCard>
  );
}
