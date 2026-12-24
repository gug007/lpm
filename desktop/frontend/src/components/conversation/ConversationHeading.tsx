import type { ReactNode } from "react";
import { OWN_DIRECTION } from "../ownDirection";

// 20, 17 and 15 px over the answer's 14, each with more room above it than under,
// so a long answer's sections stand apart.
const LOOKS = {
  1: "mb-2 mt-6 text-xl leading-snug",
  2: "mb-1.5 mt-5 text-[17px] leading-snug",
  3: "mb-1 mt-4 text-[15px] leading-snug",
};

export function ConversationHeading({ level, children }: { level: 1 | 2 | 3; children?: ReactNode }) {
  const Tag = `h${level}` as const;
  return <Tag className={`${OWN_DIRECTION} ${LOOKS[level]} font-semibold first:mt-1`}>{children}</Tag>;
}
