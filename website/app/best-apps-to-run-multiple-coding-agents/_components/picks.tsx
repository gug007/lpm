import { SectionHeader } from "@/components/section-header";
import { AppPicks } from "@/components/vs/app-picks";
import { APPS } from "./apps-data";

export default function Picks() {
  return (
    <section id="picks" className="scroll-mt-20 py-16 sm:py-20">
      <div className="max-w-5xl mx-auto px-6">
        <SectionHeader
          eyebrow="The ten apps"
          title="What each app is best for"
          description="lpm is ours. Each app has the reason to pick it and one thing to know first."
          className="mb-10"
        />
        <AppPicks picks={APPS} />
      </div>
    </section>
  );
}
