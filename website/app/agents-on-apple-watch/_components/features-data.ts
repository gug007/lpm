import type { WatchShot } from "./watch-screen";

export type Feature = {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  legend?: { label: string; body: string; tone: string }[];
  shots: WatchShot[];
};

// Real Watch screens from the simulator, against lpm Link's sample projects.
export const FEATURES: Feature[] = [
  {
    id: "needs-you",
    eyebrow: "The list",
    title: "Every agent that needs you, first",
    description:
      "Open lpm on your Apple Watch and the list starts with what's holding work up. Each row names the project, the agent and the question, and how long it's been waiting.",
    legend: [
      { label: "Permission", body: "an agent wants to run something", tone: "text-amber-400" },
      { label: "Question", body: "an agent or automation needs an answer", tone: "text-sky-400" },
      { label: "Finished", body: "a turn is done, if you want to reply", tone: "text-emerald-400" },
    ],
    shots: [
      {
        src: "/lpm-link/watch-needs-you.jpg",
        alt: "lpm on Apple Watch listing a Claude permission prompt in billing-api and a Claude question in checkout-web",
        caption: "Prompts and questions sit at the top.",
      },
      {
        src: "/lpm-link/watch-list-finished.jpg",
        alt: "Further down the list on Apple Watch, a finished Codex turn in the web project",
        caption: "Finished turns come after.",
      },
    ],
  },
  {
    id: "permissions",
    eyebrow: "Permission prompts",
    title: "Allow, deny, or say what to do instead",
    description:
      "When Claude Code or Codex asks to run a command, the Watch shows the command in full before you decide. Deny and Allow sit side by side, and Tell Claude or Tell Codex takes a reply in your own words, or a suggestion in one tap.",
    shots: [
      {
        src: "/lpm-link/watch-command.jpg",
        alt: "A Claude Code permission prompt on Apple Watch: Do you want to proceed? with the Bash command rm -rf build && npm run build",
        caption: "The question, then exactly what would run.",
      },
      {
        src: "/lpm-link/watch-permission.jpg",
        alt: "Deny and Allow buttons side by side on Apple Watch, with Tell Claude below",
        caption: "Deny or Allow in one tap.",
      },
      {
        src: "/lpm-link/watch-tell-claude.jpg",
        alt: "Tell Claude on Apple Watch with a What to do instead field and the suggestions Ask me first and Try another way",
        caption: "Or tell the agent what to do instead.",
      },
    ],
  },
  {
    id: "questions",
    eyebrow: "Questions",
    title: "Questions, with their choices as buttons",
    description:
      "When an agent offers you choices, or a scheduled automation asks before it goes on, the question leads and every option is its own button. Something else lets you answer in your own words.",
    shots: [
      {
        src: "/lpm-link/watch-question.jpg",
        alt: "Claude asks on Apple Watch: Which colour should the cart badge be? with Orange as the first choice",
        caption: "An agent's choice.",
      },
      {
        src: "/lpm-link/watch-automation-question.jpg",
        alt: "The Nightly release automation asks on Apple Watch: Which branch should the release go out from? with main and release/2.4",
        caption: "An automation's question.",
      },
    ],
  },
  {
    id: "reply",
    eyebrow: "Finished turns",
    title: "Reply when an agent finishes",
    description:
      "A finished turn shows the agent's summary and how much it changed. Reply to keep it going, with suggestions and your recent replies a tap away. Every answer ends with a clear outcome: sent, or not sent and why.",
    shots: [
      {
        src: "/lpm-link/watch-finished.jpg",
        alt: "Codex finished in web on Apple Watch: Added the retry to the upload queue and a test for it. 2 files, +14 −3",
        caption: "What it did.",
      },
      {
        src: "/lpm-link/watch-reply.jpg",
        alt: "Reply suggestions on Apple Watch: Continue, Looks good, commit it, Run the tests, Explain the change",
        caption: "Reply in a tap.",
      },
      {
        src: "/lpm-link/watch-sent.jpg",
        alt: "A green tick on Apple Watch with Sent to Release notes",
        caption: "Sent, and you know it.",
      },
    ],
  },
  {
    id: "talk",
    eyebrow: "Talk",
    title: "Start new work by voice",
    description:
      "Tap the mic and say what should happen: restart a project, or start Claude Code or Codex on a task. lpm shows the plan step by step, and nothing runs until you approve it. If it needs to know which project, pick it on the Watch.",
    shots: [
      {
        src: "/lpm-link/watch-talk-recents.jpg",
        alt: "Talk on Apple Watch with a What should happen? field and the recent request Restart storefront",
        caption: "Say it, or tap a recent one.",
      },
      {
        src: "/lpm-link/watch-talk.jpg",
        alt: "Talk on Apple Watch asking Run this plan? with one step, Restart storefront, and an Approve button",
        caption: "Approve the plan.",
      },
      {
        src: "/lpm-link/watch-talk-pick.jpg",
        alt: "A Talk plan on Apple Watch to start Claude Code on Fix the login bug, asking Which project?",
        caption: "Fill in what it's missing.",
      },
      {
        src: "/lpm-link/watch-talk-ready.jpg",
        alt: "Run this plan on Apple Watch: in storefront, start Claude Code, now, with Approve",
        caption: "Ready to run.",
      },
    ],
  },
  {
    id: "watch-face",
    eyebrow: "Watch face",
    title: "How many need you, at a glance",
    description:
      "Put lpm in a corner or a circle of your watch face to see the count. In the Smart Stack, lpm shows the first question. If the count hasn't been refreshed in a while, it dims and says when it last updated.",
    shots: [
      {
        src: "/lpm-link/watch-face.jpg",
        alt: "An Apple Watch face with two lpm complications, each showing that 3 agents need you",
        caption: "Complications.",
      },
      {
        src: "/lpm-link/watch-smart-stack.jpg",
        alt: "The Apple Watch Smart Stack with lpm: 3 need you, billing-api, Do you want to proceed?",
        caption: "Smart Stack.",
      },
    ],
  },
];
