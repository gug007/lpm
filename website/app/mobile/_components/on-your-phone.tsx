import Link from "next/link";
import {
  Check,
  GitPullRequest,
  MonitorSmartphone,
  SlidersHorizontal,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { FeatureCard } from "@/components/feature-card";
import { SectionHeader } from "@/components/section-header";
import { STATUS_AGENT_NAMES } from "@/lib/app-facts";
import {
  AUTOMATIONS_PATH,
  LINUX_HOST_PATH,
  MAC_MINI_PATH,
  TOKEN_USAGE_PATH,
} from "@/lib/links";

const LINK =
  "font-medium text-gray-700 underline decoration-gray-300 underline-offset-2 hover:text-gray-900 dark:text-gray-300 dark:decoration-gray-600 dark:hover:text-white";

const TILES: { icon: LucideIcon; title: string; body: string; items: string[] }[] = [
  {
    icon: MonitorSmartphone,
    title: "The live terminal",
    body: "The session itself, not a screenshot: streamed live with its scrollback, and it catches up on what you missed. Tap Take control and it moves to your phone, resized to fit.",
    items: [
      "A keys row with esc, tab, ctrl+C, arrows and paste",
      "Drag to scroll, even in full-screen agent views",
      "One screen has control at a time; take it back on the Mac in a click",
    ],
  },
  {
    icon: Sparkles,
    title: "A full prompt composer",
    body: "The desktop composer, rebuilt for your thumbs. What you type shows up in the same terminal's prompt box on the Mac, and the other way round.",
    items: [
      "/ commands, and @ mentions for files, branches and logs",
      "Rewrite a draft with AI, up to five variants",
      "Attach photos, screenshots or files",
      "Searchable prompt history with favorites and folders",
    ],
  },
  {
    icon: GitPullRequest,
    title: "Review and ship",
    body: "Read what the agent just wrote and ship it from wherever you are. The diff refreshes live while the agent keeps editing.",
    items: [
      "Inline diffs, file by file, with viewed marks",
      "Commit with an AI-written message",
      "Push, pull, fetch and switch branches",
      "Open a GitHub pull request, or ask the agent about a diff",
    ],
  },
  {
    icon: SlidersHorizontal,
    title: "The whole workspace",
    body: "Everything you do to a project on the Mac. It all runs there; running an action or opening a terminal needs the lpm window open.",
    items: [
      "Start and stop projects, with profiles",
      "Toggle services, read their logs, run actions",
      "Duplicate a project into up to 50 copies",
      "Run one prompt in 2 to 10 copies at once",
    ],
  },
];

export default function OnYourPhone() {
  return (
    <section className="py-20 sm:py-24 bg-gray-50/60 dark:bg-white/[0.02]">
      <div className="max-w-4xl mx-auto px-6">
        <SectionHeader
          eyebrow="On your phone"
          title="The real terminal, and everything around it"
          description="Not a status page and not a remote desktop: the same sessions, composer, review and project controls you have on the Mac."
          className="mb-12"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {TILES.map(({ icon, title, body, items }) => (
            <FeatureCard
              key={title}
              icon={icon}
              title={title}
              size="lg"
              onTint
              after={
                <ul className="mt-4 space-y-2 text-sm text-gray-700 dark:text-gray-300">
                  {items.map((item) => (
                    <li key={item} className="flex gap-2">
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                        aria-hidden
                      />
                      {item}
                    </li>
                  ))}
                </ul>
              }
            >
              {body}
            </FeatureCard>
          ))}
        </div>
        <p className="mx-auto mt-10 max-w-3xl text-center text-sm leading-relaxed text-gray-500 dark:text-gray-400">
          Also on the phone: every {STATUS_AGENT_NAMES} agent across your
          projects, marked Needs you, Working, Done or Problem;{" "}
          <Link href={AUTOMATIONS_PATH} className={LINK}>
            automations
          </Link>{" "}
          you can create, run and reply to;{" "}
          <Link href={TOKEN_USAGE_PATH} className={LINK}>
            Claude and Codex usage limits
          </Link>
          ; encrypted notes and shared memory; project config; and more than
          one computer, like{" "}
          <Link href={MAC_MINI_PATH} className={LINK}>
            a Mac mini
          </Link>{" "}
          or{" "}
          <Link href={LINUX_HOST_PATH} className={LINK}>
            a Linux server
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
