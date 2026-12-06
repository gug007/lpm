import { LessonSection } from "@/components/lesson-section";

const STEPS = [
  {
    title: "Choose how much a project tells you",
    body: "Right-click a project and open Notifications: All, Only when it needs me, or Off. Only when it needs me stays quiet when an agent finishes and speaks up when one is waiting on you.",
  },
  {
    title: "Give it a sound of its own",
    body: "Pick Bell, Marimba or Soft, any sound on your Mac, or an audio file of your own, so you know which project is calling before you look.",
  },
  {
    title: "Mute it for a while",
    body: "Mute a project for an hour, five hours, until tomorrow morning, or a time you pick. The mute lifts by itself, and Settings › Notifications lists every project you changed.",
  },
];

export default function NotificationsLesson() {
  return (
    <LessonSection
      id="watch-notifications"
      lesson="project-notifications"
      title="Quiet a noisy project"
      description="A lesson from the lpm series: one project set to speak up only when it needs you, given its own sound, then muted until a time you pick."
      steps={STEPS}
    />
  );
}
