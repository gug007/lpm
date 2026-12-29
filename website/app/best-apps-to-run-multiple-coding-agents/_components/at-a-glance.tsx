import { SectionHeader } from "@/components/section-header";
import { GlanceTable } from "@/components/vs/glance-table";
import { checkedLabel } from "@/lib/rival-facts";
import { APPS, APPS_CHECKED, type AppRow } from "./apps-data";

const COLUMNS: { key: Exclude<keyof AppRow, "name" | "href">; label: string }[] = [
  { key: "runsOn", label: "Runs on" },
  { key: "agents", label: "Agents" },
  { key: "keptApart", label: "Keeps agents apart" },
  { key: "needsYou", label: "Shows who needs you" },
  { key: "phone", label: "Phone app" },
  { key: "price", label: "Price" },
];

export default function AtAGlance() {
  return (
    <section id="at-a-glance" className="scroll-mt-20 py-16 sm:py-20">
      <div className="max-w-6xl mx-auto px-6">
        <SectionHeader
          eyebrow="At a glance"
          title="The ten apps side by side"
          description={`Read on each app's own site, docs or repository on ${checkedLabel(APPS_CHECKED)}. Where they say nothing, the cell says so instead of "no".`}
          className="mb-10"
        />
        <GlanceTable columns={COLUMNS} rows={APPS} />
      </div>
    </section>
  );
}
