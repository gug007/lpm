import { SectionHeader } from "@/components/section-header";
import { OutputHelpFlow } from "./output-help-flow";
import { OutputTroubleList } from "./output-trouble-list";

export default function SetupSteps() {
  return (
    <section id="setup" className="border-t border-gray-200 py-20 sm:py-24 dark:border-gray-800">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="How it works"
          title="What happens after you paste"
          description="Claude Code runs your script and shows what it prints. Codex reads a list from its config. If the line doesn't appear, the fixes are below."
        />
        <OutputHelpFlow />
        <div id="troubleshooting" className="mx-auto mt-16 max-w-3xl scroll-mt-24">
          <h3 className="mb-2 text-center text-xl font-bold tracking-tight">Troubleshooting</h3>
          <p className="mb-6 text-center text-sm text-gray-500 dark:text-gray-400">
            The usual reasons a status line stays blank or looks wrong.
          </p>
          <OutputTroubleList />
        </div>
      </div>
    </section>
  );
}
