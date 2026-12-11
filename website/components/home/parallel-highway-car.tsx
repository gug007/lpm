import type { CSSProperties } from "react";

type Props = {
  color: string;
  className: string;
  style?: CSSProperties;
};

export function HighwayCar({ color, className, style }: Props) {
  return (
    <span
      className={`absolute h-8 w-16 rounded-[9px] ${className}`}
      style={{ backgroundColor: color, ...style }}
    >
      <span className="absolute top-[5px] right-2.5 h-[22px] w-3 rounded-[3px] bg-white/70" />
    </span>
  );
}
