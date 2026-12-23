import { Callout } from "@/components/config/callout";
import { DocLink } from "@/components/config/doc-link";
import { Section } from "@/components/config/section";
import { InstallStepsList } from "@/components/install-steps-list";
import { P } from "@/components/prose";
import { docsPath } from "@/lib/docs-pages";
import type { InstallStep } from "@/lib/install-steps";
import { MOBILE_PATH, VOICETOTEXT_URL, WATCH_PATH } from "@/lib/links";
import { DocsHeading } from "../docs-heading";
import { GuideLesson } from "../guide-lesson";
import { GuideList } from "../guide-list";
import { GuideMore } from "../guide-more";

const START: InstallStep[] = [
  {
    text: "Click Talk, at the bottom of the sidebar.",
  },
  {
    text: "Say the project, whether you want a copy of it, and what to do: “In a duplicate of saas-app, fix the login bug”. Then click Done. If you type it instead, press Enter.",
  },
  {
    text: "Read the plan: where it runs, which agent starts, and the task it gets. Each part is a menu or a text box, so you can change any of them.",
  },
  {
    text: "Click Approve, or press Enter. lpm makes the copy, starts the agent in it and sends the task, while you stay where you are.",
  },
];

export function TalkGuide() {
  return (
    <Section
      title="Talk"
      description="Tell lpm what to do in one sentence, out loud or typed. It turns the sentence into a short plan you can change, and nothing runs until you approve it."
    >
      <GuideLesson lesson="talk-start-agent" />

      <DocsHeading id="start">Start an agent with a sentence</DocsHeading>
      <InstallStepsList steps={START} />

      <DocsHeading id="ask">What you can ask for</DocsHeading>
      <GuideList
        items={[
          "A new agent, in the project itself, a duplicate or a worktree. Name the agent if you want a certain one, and its model too: “with Codex”.",
          "A message to an agent that is already open, now, after its turn, or at a time you say.",
          "Services and actions: “restart the api in saas-app”, “run the tests”.",
          <>
            A{" "}
            <DocLink href={docsPath("todos-and-board")}>to-do</DocLink>{" "}for
            later, with a day if you say one, or one you saved: “run the Stripe
            one with Codex”.
          </>,
          <>
            A new agent at a set time, once, every day, on weekdays or every
            week. lpm saves it as an{" "}
            <DocLink href={docsPath("automations")}>automation</DocLink>.
          </>,
          "Two to four of these in one sentence. They run in order, and you can drop any part before you approve.",
          "A question, such as “what's running?”. You get the answer, and there is nothing to approve.",
        ]}
      />
      <p className={`mt-4 ${P}`}>
        “Here” means the project you have open, and “this agent” means the
        agent in the tab in front of you.
      </p>

      <DocsHeading id="change">Fix the plan</DocsHeading>
      <GuideList
        items={[
          "What you said sits above the plan. Edit fixes a word that came out wrong, and Say again starts over.",
          "Change keeps the plan and takes only the difference: “use Codex”, “in a worktree”.",
          "If you named no project, the first line asks which one, and Approve waits until you pick it.",
          "If a step fails, the plan stops there. Retry it, skip it or close the plan.",
        ]}
      />

      <Callout title="Speaking needs a Mac">
        <p>
          On a Mac, Talk listens through{" "}
          <DocLink href={VOICETOTEXT_URL}>VoiceToText</DocLink>, a separate,
          free app. With it installed, Talk starts listening as soon as you
          open it. On Windows, on Linux and on a Mac without VoiceToText, type
          the sentence. The plan is the same.
        </p>
      </Callout>

      <DocsHeading id="phone">From your phone or Watch</DocsHeading>
      <p className={P}>
        In <DocLink href={docsPath("phone")}>lpm Link</DocLink>, Talk is the
        button at the top of your projects, on iPhone, iPad and Android. Say or
        type the sentence, check the plan and tap Approve. The agent starts on
        your computer, so lpm has to be open there. On Apple Watch, tap the mic
        at the top.
      </p>

      <DocsHeading id="good-to-know">Good to know</DocsHeading>
      <GuideList
        items={[
          "The agent picked under AI model in Settings, Agents, turns your words into the plan. That's Claude Code unless you change it, and it has to be installed and signed in.",
          "It only sorts the sentence into a plan. The work starts when the agent gets the task.",
          "A plan for later says Schedule in place of Approve, and a to-do says Save.",
        ]}
      />

      <GuideMore
        links={[
          { href: docsPath("copies-and-worktrees"), label: "copies and worktrees" },
          { href: MOBILE_PATH, label: "everything lpm Link does" },
          { href: WATCH_PATH, label: "agents on Apple Watch" },
        ]}
      />
    </Section>
  );
}
