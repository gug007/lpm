import { LessonSection } from "@/components/lesson-section";

const STEPS = [
  {
    title: "See who needs you",
    body: "Open lpm on your Watch: every agent waiting on a permission, a question or a reply is in one list, with its project and whether it's Claude Code or Codex.",
  },
  {
    title: "Answer with a tap",
    body: "Allow or deny a permission, or tell Claude what to do instead. Pick one of a question's choices. Reply to a finished turn with a suggestion or your own words.",
  },
  {
    title: "Start new work",
    body: "Tap the microphone, say what should happen, check the plan and tap Approve: the agent starts on your computer.",
  },
];

export default function WatchLesson() {
  return (
    <LessonSection
      lesson="claude-code-codex-apple-watch"
      title="See it on a Watch"
      description="A lesson from the lpm series: a permission, a question and a finished turn answered from Apple Watch, then new work started with Talk."
      steps={STEPS}
    />
  );
}
