import { OTHER_RESUME_AGENT_NAMES, OTHER_STATUS_AGENT_NAMES } from "@/lib/app-facts";

export const FEATURE_FAQS = [
  {
    question: "Are any features paid or behind an account?",
    answer:
      "None. Every feature on this page ships in the free, MIT-licensed app, and nothing asks you to sign up; the lpm Link phone app costs nothing on the App Store or Google Play either.",
  },
  {
    question: "Which features need Claude Code or Codex?",
    answer:
      `Fork, slash-command autocomplete, and model switching work only with Claude Code and Codex, and pinning an account per project is Claude Code only. The chat view and copy last answer also work with OpenCode 2. Session resume also covers ${OTHER_RESUME_AGENT_NAMES}. Live status and alerts extend to ${OTHER_STATUS_AGENT_NAMES}, though Cursor CLI never shows Needs you. The launchers also cover Gemini CLI and OpenCode, and any other CLI runs in a terminal or behind a button. You install and sign in to each agent yourself.`,
  },
  {
    question: "Do duplicates or worktrees get their own ports?",
    answer:
      "Only if you turn it on. By default each copy runs the original's commands on the original's ports, so one runs at a time, and lpm checks for a busy port before starting a project and can stop whatever holds it. Turn on Give each copy its own ports under Options in the Duplicate or New worktree window: copy 1 then runs on 3100 where the original uses 3000, copy 2 on 3200, and each service gets its port as PORT for its command to read. lpm still doesn't isolate containers or databases.",
  },
  {
    question: "Do my dev servers and automations keep running when lpm is closed?",
    answer:
      "Dev servers do: they keep running after you quit or update lpm, and the app picks them up again when you reopen it. To end them too, turn on Stop services when lpm quits in Settings. In-app terminals keep running through an update, and when you quit while an agent is mid-task they keep going too, unless you turn that off in Settings; with nothing at work they end when you quit. Automations need lpm open on an awake computer; a run that came due while it wasn't fires once when lpm is back. For Claude Code and Codex runs that keep going after your laptop closes, pair an always-on Mac such as a Mac mini, or add a Linux host.",
  },
  {
    question: "Which features talk to the network?",
    answer:
      "A few, and none of them let lpm read your code. Update checks go to GitHub, AI commit messages go through the agent CLI you installed under your own account, and links to your other computers, servers, and phones are direct. Two things cross a relay: phone push alerts, sealed so the relay can't read them, and a tab you share with someone's browser, encrypted end to end between their browser and your computer. The CLI and lpm Link have no analytics built in. The desktop app sends crash reports and a daily usage ping with no ID on it, and both can be turned off in Settings.",
  },
  {
    question: "Can I use lpm from my phone or another computer?",
    answer:
      "Yes. The lpm Link app mirrors terminals and controls projects from an iPhone, iPad or Android phone and answers agents from an Apple Watch, Connect computers lets one computer running lpm drive another, such as a Mac mini that stays on, and a Linux host or SSH project runs work on a server. Every command runs on the machine that owns the project, so it has to be on and reachable, for example over your home network or Tailscale.",
  },
];
