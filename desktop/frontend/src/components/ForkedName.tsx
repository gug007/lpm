import type { CSSProperties, ReactNode } from "react";
import { ForkNumber } from "./ForkNumber";

interface ForkedNameProps {
  n: number;
  /** The tone of the session's state, worn by the mark and the name as one. */
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

/** A forked session's name behind its fork mark. While its agent works, one
 *  shimmer runs from the mark's icon to the end of the name (`.forked-name`). */
export function ForkedName({ n, className = "", style, children }: ForkedNameProps) {
  return (
    <span className={`forked-name flex min-w-0 items-center gap-[5px] ${className}`} style={style}>
      <ForkNumber n={n} />
      {children}
    </span>
  );
}
