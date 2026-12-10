import { LessonSection } from "@/components/lesson-section";

const STEPS = [
  {
    title: "Save a login for the project",
    body: "Right-click the project, point to More, choose Browser & Sign-ins and click Add login. Pick when agents may use it, and paste the authenticator key if the site asks for a code.",
  },
  {
    title: "Ask Claude for something on that site",
    body: "Claude opens Sentry in the project's browser, finds it signed out and runs lpm signin. A card shows up on your computer and your phone.",
  },
  {
    title: "Allow, and check Activity",
    body: "lpm types the password and the code in. Claude reloads and gets to work, and Activity records that Claude signed in, with your OK.",
  },
];

export default function LoginLesson() {
  return (
    <LessonSection
      lesson="claude-code-website-login"
      title="Watch Claude sign in to Sentry"
      description="A lesson from the lpm series: a login saved for a project, Claude's sign-in allowed with one click, and the Activity list afterwards."
      steps={STEPS}
    />
  );
}
