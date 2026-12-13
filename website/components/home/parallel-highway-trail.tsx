type Props = {
  color: string;
  step: number;
};

const STEPS = ["hw-trail-1", "hw-trail-2", "hw-trail-3"];

export function HighwayTrail({ color, step }: Props) {
  return (
    <span
      className={`${STEPS[step]} absolute inset-y-1 left-0 min-w-8 rounded-full sm:min-w-[46px]`}
      style={{
        backgroundImage: `linear-gradient(90deg, transparent, color-mix(in srgb, ${color} 42%, transparent))`,
      }}
    >
      <span
        className="absolute inset-y-0.5 right-0 w-8 rounded-full shadow-[0_1px_2px_rgba(15,23,42,0.2)] sm:w-[46px]"
        style={{ backgroundColor: color }}
      >
        <span className="absolute inset-y-1 right-1.5 w-2 rounded-full bg-white/80 sm:w-2.5" />
      </span>
    </span>
  );
}
