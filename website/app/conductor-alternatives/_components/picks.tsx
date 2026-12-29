import { SectionHeader } from "@/components/section-header";
import { AppPicks } from "@/components/vs/app-picks";
import { ALTERNATIVES } from "./alternatives-data";

const PICKS = ALTERNATIVES.map((tool) => ({ ...tool, license: tool.source }));

export default function Picks() {
  return (
    <section id="picks" className="scroll-mt-20 py-16 sm:py-20">
      <div className="max-w-5xl mx-auto px-6">
        <SectionHeader
          eyebrow="The alternatives"
          title="Ten Conductor alternatives, and who each one suits"
          description="lpm is ours. The other nine are the ones we would point you to if it did not exist."
          className="mb-10"
        />
        <AppPicks picks={PICKS} />
      </div>
    </section>
  );
}
