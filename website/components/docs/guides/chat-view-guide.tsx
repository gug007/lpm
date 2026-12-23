import { DocLink } from "@/components/config/doc-link";
import { Section } from "@/components/config/section";
import { InstallStepsList } from "@/components/install-steps-list";
import { P } from "@/components/prose";
import { docsPath } from "@/lib/docs-pages";
import type { InstallStep } from "@/lib/install-steps";
import { CHAT_VIEW_PATH, TOKEN_USAGE_PATH, lessonPath } from "@/lib/links";
import { DocsHeading } from "../docs-heading";
import { GuideKey } from "../guide-key";
import { GuideLesson } from "../guide-lesson";
import { GuideList } from "../guide-list";
import { GuideMore } from "../guide-more";

const OPEN: InstallStep[] = [
  {
    text: "Open a tab running Claude Code, Codex or OpenCode 2.",
  },
  {
    text: "Click Chat at the right of the tab bar. Nothing restarts: you can switch while the agent is in the middle of a turn.",
  },
  {
    text: "Click Terminal next to it to go back. Everything you sent from the chat is there too.",
  },
];

export function ChatViewGuide() {
  return (
    <Section
      title="Chat view"
      description="Read an agent's tab as a conversation instead of a terminal: what you asked, each step it took, and what it said. It is the same session, so you can switch at any moment."
    >
      <GuideLesson lesson="chat-mode" />

      <DocsHeading id="open">Switch to the chat</DocsHeading>
      <InstallStepsList steps={OPEN} />
      <p className={`mt-4 ${P}`}>
        <GuideKey mac="⌘⇧Y" />{" "}switches either way. The choice covers every
        agent tab, and lpm remembers it.
      </p>

      <DocsHeading id="read">Read a turn</DocsHeading>
      <GuideList
        items={[
          "Your prompt is on the right. Under it, each thing the agent does is one short line. Reads and searches fold into one, and an edit says how many lines it added and removed.",
          "Click a line to open it: the diff of an edit, or the output of a command.",
          "While the agent works, the last line says what it is doing and for how long.",
          "When the turn ends, its steps fold into one line with the time it took. The files it changed are listed with the answer: click one to see what changed in it, or Review changes to read them all.",
          "Undo this turn takes back what the turn changed, after telling you what goes. It shows when lpm saved the files before the turn started.",
        ]}
      />

      <DocsHeading id="views">Choose how much it shows</DocsHeading>
      <p className={`mb-4 ${P}`}>
        Rest the pointer on Chat, or right-click the tab and open View.
      </p>
      <GuideList
        items={[
          "Focus shows only your prompts and the answers.",
          "Normal, the one you start with, puts each turn's work on one line.",
          "Detailed keeps every step, thought and edit open.",
          "Compact and Comfortable set how tight the lines sit.",
          <>
            <GuideKey mac="⌘⌥X" />{" "}shuts every step and file you opened.
          </>,
        ]}
      />

      <DocsHeading id="send">Send prompts and answer questions</DocsHeading>
      <GuideList
        items={[
          "Write in the message box under the chat and press Enter. It goes to the same session, as if you had typed it in the terminal.",
          "When Claude Code or Codex asks for permission or has a question, its answers are buttons above the message box. Click one, or pick the answer that lets you write your own.",
          "OpenCode's questions are answered in its terminal, so switch back for those.",
          "Right-click a prompt to edit and resend it, or an answer to copy it or quote it in your reply. With Claude Code and Codex you can also fork the session from there.",
          <>
            <GuideKey mac="⌘F" />{" "}finds words in the chat, and can search
            every other chat of the project too.
          </>,
        ]}
      />

      <DocsHeading id="cost">See what an answer took</DocsHeading>
      <p className={P}>
        The row under each answer shows the files it changed, the model, the
        reasoning level and the time. To add tokens and cost, click its three
        dots, then Customize footer, and turn them on. The same panel sets
        whether the row always shows, shows on hover, or shows only under the
        latest answer. Cost is what the answer would cost at API prices, not
        what a subscription bills you, and it is there for Claude Code and
        Codex.{" "}
        <DocLink href={lessonPath("claude-code-cost-per-answer")}>
          Watch it in a lesson
        </DocLink>
        .
      </p>

      <DocsHeading id="good-to-know">Good to know</DocsHeading>
      <GuideList
        items={[
          "No Chat button? The tab runs another agent, OpenCode 1 or a plain shell, or the agent hasn't started its session yet.",
          <>
            It works for projects on{" "}
            <DocLink href={docsPath("other-computers")}>
              another computer you connected
            </DocLink>
            , but not for a single folder added over SSH.
          </>,
          <>
            <DocLink href={docsPath("phone")}>lpm Link</DocLink>{" "}has the same
            Terminal and Chat switch above the message box, with answers as
            buttons.
          </>,
        ]}
      />

      <GuideMore
        links={[
          { href: CHAT_VIEW_PATH, label: "a visual interface for Claude Code" },
          { href: docsPath("agents"), label: "agents and status" },
          { href: TOKEN_USAGE_PATH, label: "token usage and limits" },
        ]}
      />
    </Section>
  );
}
