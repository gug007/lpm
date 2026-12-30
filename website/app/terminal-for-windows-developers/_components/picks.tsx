import { SectionHeader } from "@/components/section-header";
import { AppPicks } from "@/components/vs/app-picks";
import { TERMINALS } from "./terminals-data";

export default function Picks() {
  return (
    <section id="picks" className="scroll-mt-20 py-16 sm:py-20">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="The nine"
          title="What each one is best for"
          description="lpm is ours. Each has the reason to pick it and one thing to know first."
          className="mb-10"
        />
        <AppPicks picks={TERMINALS} />
      </div>
    </section>
  );
}
