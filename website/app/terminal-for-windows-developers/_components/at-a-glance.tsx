import { SectionHeader } from "@/components/section-header";
import { GlanceTable } from "@/components/vs/glance-table";
import { checkedLabel } from "@/lib/rival-facts";
import { TERMINALS, TERMINALS_CHECKED, type TerminalRow } from "./terminals-data";

const COLUMNS: { key: Exclude<keyof TerminalRow, "name" | "href">; label: string }[] = [
  { key: "runsOn", label: "Runs on" },
  { key: "installer", label: "Installer" },
  { key: "needsYou", label: "Shows who needs you" },
  { key: "keptApart", label: "Keeps agents apart" },
  { key: "devServers", label: "Dev servers" },
  { key: "shells", label: "Shells and WSL" },
];

export default function AtAGlance() {
  return (
    <section id="at-a-glance" className="scroll-mt-20 py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-6">
        <SectionHeader
          eyebrow="At a glance"
          title="The nine side by side, on Windows"
          description={`All nine are free to use. Read in each one's docs, releases or code on ${checkedLabel(TERMINALS_CHECKED)}; we didn't run them side by side.`}
          className="mb-10"
        />
        <GlanceTable columns={COLUMNS} rows={TERMINALS} />
      </div>
    </section>
  );
}
