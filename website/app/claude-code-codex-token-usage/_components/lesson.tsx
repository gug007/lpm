import { LessonSection } from "@/components/lesson-section";

const STEPS = [
  {
    title: "Read the row under a reply",
    body: "Switch a Claude Code or Codex tab to Chat. When an answer finishes, a row under it lists the files it changed, the model, the reasoning level and the time.",
  },
  {
    title: "Turn on Tokens and Cost",
    body: "Click the three dots under any reply, choose Customize footer and switch on Tokens and Cost. They show in every conversation, always, on hover or under the latest reply.",
  },
  {
    title: "Hover for the breakdown",
    body: "Point at the row to see the tokens written, read new and read from cache. The cost is at API prices, not what a subscription bills. The context meter shows a whole Claude session's cost.",
  },
];

export default function Lesson() {
  return (
    <LessonSection
      lesson="claude-code-cost-per-answer"
      title="See what each Claude Code and Codex answer cost"
      description="A short lesson from the lpm series: Claude Code adds a feature, then you turn on tokens and cost under its replies, read the full breakdown, and see the same under Codex answers."
      steps={STEPS}
    />
  );
}
