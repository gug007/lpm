import type { CSSProperties } from "react";

type Props = {
  color: string;
  step: number;
};

// Fills the stretch of road it is in while its turn lasts. `step` is how many
// tasks drive before it, and the car's size comes from the road (.hw-road).
export function HighwayTrail({ color, step }: Props) {
  return (
    <span
      className="hw-trail absolute left-0 rounded-full"
      style={
        {
          "--hw-step": step,
          backgroundImage: `linear-gradient(90deg, transparent, color-mix(in srgb, ${color} 42%, transparent))`,
        } as CSSProperties
      }
    >
      <span
        className="hw-car absolute right-0 rounded-full shadow-[0_1px_2px_rgba(15,23,42,0.2)]"
        style={{ backgroundColor: color }}
      >
        <span className="hw-window absolute rounded-full bg-white/80" />
      </span>
    </span>
  );
}
