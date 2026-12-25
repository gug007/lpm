import type { TokenUsage, UsageBreakdown } from "../../types";
import { ProviderDonut } from "./ProviderDonut";
import { ModelsList } from "./ModelsList";
import type { ModelRow } from "./modelRows";
import { CompositionBar } from "./CompositionBar";

interface BreakdownPanelProps {
  providers: UsageBreakdown[];
  models: ModelRow[];
  totals: TokenUsage;
}

// A narrow column beside the chart, or the page's full width under it: there
// the ring and the composition share a row, with the models below them.
export function BreakdownPanel({ providers, models, totals }: BreakdownPanelProps) {
  return (
    <div className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] p-4">
      <h2 className="text-sm font-semibold">Breakdown</h2>
      <div className="flex flex-1 flex-col gap-4 pt-4 @min-[560px]/stats:@max-[800px]/stats:grid @min-[560px]/stats:@max-[800px]/stats:grid-cols-2 @min-[560px]/stats:@max-[800px]/stats:gap-x-8">
        <div className="flex flex-1 items-center">
          <ProviderDonut providers={providers} total={totals.totalTokens} />
        </div>
        {models.length > 0 && (
          <div className="border-t border-[var(--border)] pt-4 @min-[560px]/stats:@max-[800px]/stats:order-last @min-[560px]/stats:@max-[800px]/stats:col-span-2">
            <ModelsList rows={models} />
          </div>
        )}
        <div className="border-t border-[var(--border)] pt-4 @min-[560px]/stats:@max-[800px]/stats:self-center @min-[560px]/stats:@max-[800px]/stats:border-t-0 @min-[560px]/stats:@max-[800px]/stats:pt-0">
          <div className="mb-2.5 text-[12px] font-medium text-[var(--text-secondary)]">Token composition</div>
          <CompositionBar totals={totals} />
        </div>
      </div>
    </div>
  );
}
