import { LessonSection } from "@/components/lesson-section";

const STEPS = [
  {
    title: "Let agents work on both Macs",
    body: "Connect the Mac mini in Settings, under Connections, and turn on Agents work on both Macs. A computers button then shows at the bottom of your project, and its menu says which ones can help.",
  },
  {
    title: "Ask for the tests or the build",
    body: "Claude Code splits a long test suite between the two Macs, and Codex can send a whole build to the mini and get the result back. Your changes go along, committed or not.",
  },
  {
    title: "Choose who does the work",
    body: "Allow commands on the other Mac once, or always in a project. In the menu, switch off This Mac to leave the work to the mini, or choose Spare this Mac on battery.",
  },
];

export default function ShareWorkLesson() {
  return (
    <LessonSection
      id="watch-share-work"
      lesson="claude-code-codex-multiple-computers"
      title="Share heavy builds and tests with the Mac mini"
      description="An agent on your laptop doesn't have to run everything there. This lesson lets Claude Code and Codex use both Macs for the slow parts, so the laptop stays free."
      steps={STEPS}
    />
  );
}
