import { DocLink } from "@/components/config/doc-link";
import { Section } from "@/components/config/section";
import { InstallStepsList } from "@/components/install-steps-list";
import { P } from "@/components/prose";
import { docsPath } from "@/lib/docs-pages";
import type { InstallStep } from "@/lib/install-steps";
import { PARALLEL_PATH, REVIEW_CHANGES_PATH, lessonPath } from "@/lib/links";
import { CliCommand } from "../cli-command";
import { DocsHeading } from "../docs-heading";
import { GuideKey } from "../guide-key";
import { GuideLesson } from "../guide-lesson";
import { GuideList } from "../guide-list";
import { GuideMore } from "../guide-more";

const WRITE: InstallStep[] = [
  {
    text: "Click To-dos, at the bottom of the sidebar. Every project's to-dos are on this one page.",
  },
  {
    text: "Type what an agent should do. The first line is the title, and the whole text is the prompt the agent gets. Shift+Enter adds a line.",
  },
  {
    text: "Type @ to pick the project it's for, then press Enter to save. Without a project it waits in the Inbox until you pick one.",
  },
];

const RUN: InstallStep[] = [
  {
    text: "Click the to-do. Change the prompt if you like, and pick the agent.",
  },
  {
    text: "It runs in a new tab of the project. To give it a duplicate or a worktree instead, click Options and pick one.",
  },
  {
    text: "Click Run in, followed by the project's name. A tab named after the to-do opens with the agent already at work, and the to-do moves to Running.",
  },
  {
    text: "When the agent's turn ends, the to-do waits under Needs your review with the agent's answer and the files it changed. Click Review changes, then Mark done, or Run again.",
  },
];

export function TodosGuide() {
  return (
    <Section
      title="To-dos and the board"
      description="Write work down now and hand it to an agent when you're ready. The board then shows every agent as a card, from the ones that need you to the ones that are done."
    >
      <GuideLesson lesson="todos" />

      <DocsHeading id="write">Write a to-do</DocsHeading>
      <InstallStepsList steps={WRITE} />
      <p className={`mt-4 mb-3 ${P}`}>There are other ways in, too:</p>
      <GuideList
        items={[
          "Already typing a prompt to an agent? Click the arrow beside Send and choose Save as to-do.",
          <>
            Say it to <DocLink href={docsPath("talk")}>Talk</DocLink>: “add a
            to-do for saas-app”, and what it is.
          </>,
          <>
            From a terminal, or by an agent:{" "}
            <CliCommand>lpm todo add</CliCommand>.{" "}
            <CliCommand>lpm todo</CliCommand>{" "}lists them.
          </>,
        ]}
      />

      <DocsHeading id="run">Run one with an agent</DocsHeading>
      <InstallStepsList steps={RUN} />
      <p className={`mt-4 ${P}`}>
        To run several at once, hold ⌘, or Ctrl on Windows and Linux, and click
        each one. The button at the top then runs them side by side, each in
        its own duplicate.
      </p>

      <DocsHeading id="order">Keep the list in order</DocsHeading>
      <GuideList
        items={[
          "What needs your answer comes first, then what needs your review, then what's running. Up next holds the next three to-dos, and Later the rest.",
          "Drag a to-do by the handle at its left to change the order.",
          "Next on gives a to-do a day. It waits in Later until then, and goes first in Up next when the day comes.",
          "Click a project at the top to see only its to-dos. In a project, click the three dots above the terminal and choose To-dos to have them in a tab.",
        ]}
      />

      <DocsHeading id="board">See every agent on the board</DocsHeading>
      <GuideLesson lesson="lpm-board-every-agent" />
      <p className={`mt-4 mb-4 ${P}`}>
        Click the board button at the top of the sidebar, or press{" "}
        <GuideKey mac="⌘⇧B" />. Each card is one agent in the project or one of
        its copies. All projects shows every agent you have.
      </p>
      <GuideList
        items={[
          "A card's title is amber when the agent needs you and blue when it's done. Under it are the last lines of its chat or terminal.",
          "Answer a question or send a reply right on the card.",
          "Click a card to open the whole chat over the board. The left and right arrows go to the agent before or after, and Esc closes it.",
          "View sets which cards show a preview, whether it's the chat or the terminal, how tall it is, and whether cards follow the sidebar's order or the ones that need you come first.",
        ]}
      />

      <DocsHeading id="lanes">Follow the work in lanes</DocsHeading>
      <p className={`mb-4 ${P}`}>
        Click Lanes at the top of the board, and it becomes a kanban board.
        Each lane is what&rsquo;s left before the work is done, and a card
        moves on by itself. There&rsquo;s a{" "}
        <DocLink href={lessonPath("lpm-agent-kanban")}>lesson on lanes</DocLink>{" "}
        too.
      </p>
      <GuideList
        items={[
          "Up next holds your next to-dos. Click + Task to write one there, then Add to to-do or Run it. Dragging a to-do to Working runs it too. From the board, each one runs in its own worktree, or a duplicate when the project can't have one.",
          "Needs you: the agent asked something, stopped on a problem, or has a merge conflict.",
          "Working: the agent is on it.",
          "To review: the agent finished, and its changes aren't committed. Review shows them and Commit commits them.",
          "To ship: Push sends the commits, then Done says the task is finished. A card with a pull request has Merge, or Merge when green while its checks run.",
          "Done: a merged pull request brings its card here by itself. Clean up copy removes a copy you no longer need.",
        ]}
      />
      <p className={`mt-4 ${P}`}>
        Drag a card from To review to To ship and lpm asks first, then commits
        the changes, pushes them and opens a pull request, with every message
        written by AI. If the project has nowhere to open one, it only commits.
        Any lane but Needs you folds away to make room.
      </p>

      <DocsHeading id="phone">On your phone</DocsHeading>
      <p className={P}>
        <DocLink href={docsPath("phone")}>lpm Link</DocLink>{" "}has the same
        to-dos: add one, change it, run it on your computer and tick it off.
        The board is only in the desktop app.
      </p>

      <GuideMore
        links={[
          { href: docsPath("copies-and-worktrees"), label: "copies and worktrees" },
          { href: PARALLEL_PATH, label: "running Claude Code in parallel" },
          { href: REVIEW_CHANGES_PATH, label: "reviewing changes in the terminal" },
        ]}
      />
    </Section>
  );
}
