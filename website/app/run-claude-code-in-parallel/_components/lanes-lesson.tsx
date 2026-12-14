import { LessonSection } from "@/components/lesson-section";

const STEPS = [
  {
    title: "Switch the board to lanes",
    body: "Needs you, Working, To review, To ship and Done, left to right. Every agent's card sits in the lane its work has reached.",
  },
  {
    title: "Review and commit on the card",
    body: "Open the changes, then commit them with a message your own agent CLI writes from the diff. The card moves on to To ship.",
  },
  {
    title: "Push or merge, then mark it Done",
    body: "Push a branch with no pull request and mark it Done yourself, or let an open pull request merge once its checks pass and land in Done on its own.",
  },
];

export default function LanesLesson() {
  return (
    <LessonSection
      id="lanes"
      lesson="lpm-agent-kanban"
      title="Take every agent's work from review to done"
      description="A kanban board for Claude Code and Codex: answer, review, commit, push and merge, each from the agent's card."
      steps={STEPS}
    />
  );
}
