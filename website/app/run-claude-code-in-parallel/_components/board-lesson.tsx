import { LessonSection } from "@/components/lesson-section";

const STEPS = [
  {
    title: "Click the board button",
    body: "It sits at the top of the sidebar, next to the sidebar toggle. Every agent in the project and its copies becomes a card with a live preview of its terminal.",
  },
  {
    title: "Read the colors, answer on the card",
    body: "Amber needs you, blue is done, a shimmer is still working. Sorted by status, the ones that need you come first, and you can pick an answer right on the card.",
  },
  {
    title: "See every project at once",
    body: "Switch to All projects, open any agent's chat over the board, and hide previews under View so even sixteen agents fit on one screen.",
  },
];

export default function BoardLesson() {
  return (
    <LessonSection
      id="board"
      lesson="lpm-board-every-agent"
      title="Every agent on one board"
      description="Claude Code, Codex, Gemini and OpenCode across projects and copies, each a card that shows who needs you next."
      steps={STEPS}
    />
  );
}
