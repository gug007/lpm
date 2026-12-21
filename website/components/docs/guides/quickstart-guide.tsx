import { Section } from "@/components/config/section";
import { DocLink } from "@/components/config/doc-link";
import { HeroDownload } from "@/components/home/hero-download";
import { InstallStepsList } from "@/components/install-steps-list";
import { P } from "@/components/prose";
import { docsPath } from "@/lib/docs-pages";
import type { InstallStep } from "@/lib/install-steps";
import { lessonPath } from "@/lib/links";
import { GuideLesson } from "../guide-lesson";
import { GuideMore } from "../guide-more";

const STEPS: InstallStep[] = [
  {
    text: "Download lpm for your computer and open it. The Install lpm page has the steps for each system.",
  },
  {
    text: "Click + in the sidebar and pick a project folder, or paste a Git URL to clone one. lpm finds the dev servers in it.",
  },
  {
    text: "Press Start. Every service boots at once, each with its live output in a tab of its own.",
  },
  {
    text: "Click Claude or Codex in the project's header and send it a prompt from the box under the terminal. lpm doesn't install the agent CLIs: you install them and sign in yourself.",
  },
  {
    text: "To give a second agent a folder of its own, right-click the project in the sidebar and choose Duplicate, or New worktree.",
  },
];

export function QuickstartGuide() {
  return (
    <Section
      title="Quickstart"
      description="From the download to two agents working in one project, in about five minutes. No account."
    >
      <div className="rounded-2xl border border-gray-200 bg-gray-50/60 px-4 py-8 dark:border-gray-800 dark:bg-white/[0.02]">
        <HeroDownload source="docs-quickstart" />
      </div>

      <div className="mt-8">
        <InstallStepsList steps={STEPS} />
      </div>
      <p className={`mt-4 ${P}`}>
        The sidebar now shows each agent as Working, Needs you or Done, so you
        can leave them and come back when one asks for you.
      </p>

      <div className="mt-8">
        <GuideLesson lesson="lpm-in-3-minutes" />
      </div>
      <p className={P}>
        For everything else lpm does, from six agents started by one message
        to carrying on from your phone, watch{" "}
        <DocLink href={lessonPath("lpm-full-tutorial")}>the full lpm tutorial</DocLink>.
      </p>

      <GuideMore
        links={[
          { href: docsPath("install"), label: "Install lpm" },
          { href: docsPath("concepts"), label: "How lpm is organized" },
          { href: docsPath("agents"), label: "Agents and status" },
          { href: docsPath("copies-and-worktrees"), label: "Copies and worktrees" },
        ]}
      />
    </Section>
  );
}
