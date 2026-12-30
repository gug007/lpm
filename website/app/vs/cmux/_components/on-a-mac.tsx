import { CodeBlock } from "@/components/config/code-block";
import { QuickAnswer } from "@/components/vs/quick-answer";

export default function OnAMac() {
  return (
    <QuickAnswer
      eyebrow="If you have a Mac"
      question="How do cmux and lpm differ on a Mac?"
    >
      <p>
        cmux is the terminal: vertical tabs showing branch and PR status, split
        panes, a browser pane that scripts can click through, and a Unix socket
        that can create workspaces and read the screen. lpm is the project: it
        starts and stops the services the agent needs, checks the declared
        ports first, and can split the repo before the agents start — a linked
        worktree branched off the current commit, or a straight copy of the
        folder that keeps its own Git history — so nothing one agent writes
        lands on top of another&apos;s work.
      </p>
      <p>
        Both are free to use, and their configs describe different things, so
        running both on a Mac is a normal setup rather than a compromise.
      </p>
      <CodeBlock filename="Three agents, one prompt">
        {`lpm start api
lpm worktree api --count 3 --run claude --prompt "fix the flaky auth test"
lpm status --json`}
      </CodeBlock>
    </QuickAnswer>
  );
}
