import { describe, expect, it } from "vitest";
import type { FooterLesson } from "../footerLessons";
import type { AppTip } from "./appTips";
import { footerItemAt } from "./tipRotation";

const tips = ["a", "b", "c", "d"].map((id): AppTip => ({ id, segments: [id] }));
const lessons = ["x", "y"].map(
  (id): FooterLesson => ({ id, title: id, published: "2026-12-01", short: id, seconds: 60, learn: id, topic: "agents", name: id }),
);
const ids = (n: number, t: readonly AppTip[], l: readonly FooterLesson[]) =>
  Array.from({ length: n }, (_, i) => {
    const item = footerItemAt(i, t, l);
    return item?.kind === "lesson" ? `L:${item.lesson.id}` : item?.tip.id;
  });

describe("footerItemAt", () => {
  it("makes every third item a lesson and walks both lists in turn", () => {
    expect(ids(12, tips, lessons)).toEqual(["a", "b", "L:x", "c", "d", "L:y", "a", "b", "L:x", "c", "d", "L:y"]);
  });

  it("shows only tips when there are no lessons", () => {
    expect(ids(5, tips, [])).toEqual(["a", "b", "c", "d", "a"]);
  });

  it("shows only lessons when no tip applies", () => {
    expect(ids(3, [], lessons)).toEqual(["L:x", "L:y", "L:x"]);
  });

  it("has nothing to show when both lists are empty", () => {
    expect(footerItemAt(0, [], [])).toBeNull();
  });
});
