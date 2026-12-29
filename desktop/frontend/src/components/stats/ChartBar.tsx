import type { BarAmounts } from "./chartScale";
import { hatch } from "./chartHatch";
import { providerMeta } from "./statsDerive";

interface ChartBarProps {
  /** Each agent's part of the plot's height, from 0 to 1. */
  parts: BarAmounts;
  /** It isn't over yet, so it's drawn striped. */
  partial: boolean;
  gap: number;
}

/** One stacked bar: Claude at the bottom, Codex on top. */
export function ChartBar({ parts, partial, gap }: ChartBarProps) {
  const claude = Math.max(0, parts.claude * 100);
  const codex = Math.max(0, parts.codex * 100);
  if (claude === 0 && codex === 0) return <div className="h-px w-full bg-[var(--border)]" />;
  const fill = (provider: string) => {
    const { color } = providerMeta(provider);
    return partial ? hatch(color) : color;
  };
  return (
    <>
      {codex > 0 && (
        <div
          className="w-full shrink-0 rounded-t-[2px]"
          style={{ height: `${codex}%`, minHeight: 2, background: fill("codex") }}
        />
      )}
      {codex > 0 && claude > 0 && <div className="shrink-0" style={{ height: gap }} />}
      {claude > 0 && (
        <div
          className={`w-full shrink-0 ${codex > 0 ? "" : "rounded-t-[2px]"}`}
          style={{ height: `${claude}%`, minHeight: 2, background: fill("claude") }}
        />
      )}
    </>
  );
}
