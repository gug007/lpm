import { SectionHeader } from "@/components/section-header";
import { GlanceTable } from "@/components/vs/glance-table";
import { checkedLabel } from "@/lib/rival-facts";
import {
  ALTERNATIVES,
  ALTERNATIVES_CHECKED,
  CONDUCTOR_ROW,
  type GlanceRow,
} from "./alternatives-data";

const COLUMNS: { key: Exclude<keyof GlanceRow, "name" | "href">; label: string }[] = [
  { key: "runsOn", label: "Runs on" },
  { key: "price", label: "Price for one person" },
  { key: "source", label: "Source code" },
  { key: "phone", label: "Phone app" },
  { key: "devServers", label: "Starts your dev servers" },
];

const ROWS = [CONDUCTOR_ROW, ...ALTERNATIVES];

export default function AtAGlance() {
  return (
    <section id="at-a-glance" className="scroll-mt-20 py-16 sm:py-20">
      <div className="max-w-6xl mx-auto px-6">
        <SectionHeader
          eyebrow="At a glance"
          title="Conductor and the ten alternatives, side by side"
          description={`Read on each tool's own site or repository on ${checkedLabel(ALTERNATIVES_CHECKED)} or later. Where a site says nothing, the cell says so instead of "no".`}
          className="mb-10"
        />
        <GlanceTable
          columns={COLUMNS}
          rows={ROWS}
          referenceName={CONDUCTOR_ROW.name}
        />
      </div>
    </section>
  );
}
