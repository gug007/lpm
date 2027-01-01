import Link from "next/link";
import { MOBILE_PATH, PRIVACY_PATH, SHARE_TERMINAL_PATH } from "@/lib/links";
import { LINK } from "@/components/prose";
import { NetworkGroup, type Connection } from "./network-group";

const ON_ITS_OWN: Connection[] = [
  {
    what: "Crash reports",
    canTurnOff: true,
    body: "Until you turn off Send crash reports in Settings, an error lpm didn't expect goes to Sentry with your lpm and operating system versions, and never with your code, terminal output or prompts.",
  },
  {
    what: "Daily usage ping",
    canTurnOff: true,
    body: "Until you turn off Send daily usage ping in Settings, the desktop app tells a server lpm runs that it was used today, with your lpm version, operating system and processor type, how many days ago lpm was installed, once a week how many weeks ago too, and no ID. A new install also says which of six first steps it has taken, such as adding a project, sending each one once. The server keeps only daily totals.",
  },
  {
    what: "Your Git hosts",
    body: "Your own git and the GitHub or GitLab CLI, under your accounts. Check for new commits, under Settings › Git, fetches each project's remote at most every 10 minutes until you turn it off. While a project is on screen, the desktop app asks GitHub or GitLab for its branch's pull request and checks, about once a minute and every 20 seconds while checks run, and it follows the checks of each push you make until they finish. Automations that start on pull requests, CI or issues ask every two minutes while one is on. Once per launch, until it finds a star, it asks GitHub whether you've starred lpm.",
  },
  {
    what: "Update checks",
    body: "The desktop app asks GitHub's releases API for the latest version at launch and every 24 hours. Updates, and the lpm build a Linux server installs when you add it as a host, download from GitHub Releases.",
  },
  {
    what: "Skill updates",
    body: "For a global skill installed with skills.sh or linked in from a git clone, the Skills tab asks its source for a newer version at most once an hour: GitHub's API, without your account, or the clone's own remote through git. What changed reads the skill's newer files the same way, when you click it. Update runs npx skills update or git pull for you.",
  },
  {
    what: "Link icons",
    body: "When a project's About holds a link, the desktop app asks that link's site for its icon, from the site's home page, never the link itself, and keeps it on your computer for 30 days. Phones get the icon from your computer.",
  },
  {
    what: "Lesson thumbnails",
    body: "When the app suggests a video lesson, its picture loads from YouTube's image server (i.ytimg.com).",
  },
];

const WHEN_YOU_USE_IT: Connection[] = [
  {
    what: "AI features",
    body: "Commit messages, Generate with AI and prompt rewrites run through the agent CLI you installed, under your own account. lpm hosts no model.",
  },
  {
    what: "1Password",
    body: "Only when you pick a 1Password item for a project's env or as a site's login, start something whose env points at one, or lpm signs an agent in with one. The desktop app reads it with 1Password's own command line tool, under your account.",
  },
  {
    what: "Support chat",
    body: "Only when you start one. The desktop app first searches lpm's public issues and pull requests on GitHub for up to three words from your report, leaving out paths, addresses and your project names, without your account, and when one is already fixed, reads lpm's public releases to tell whether your version has the fix. It then downloads lpm's public source for your version from GitHub, again without your account, into a copy on your computer, and your own agent CLI works in it under your account, with anything you attach. A pull request goes to GitHub only once you agree, through your own GitHub sign-in, and once it's pushed the app asks GitHub, through that sign-in, for the pull request to link it.",
  },
  {
    what: "Cloud voices and images",
    body: "Only with an API key you saved in lpm. Text to Speech's OpenAI and Google voices, lpm generate and cloud-narrated videos send the text or prompt from your computer straight to OpenAI or Google (Gemini or Cloud Text-to-Speech), billed to your key. Saving a key asks its provider whether it works. Kokoro downloads its model once, from PyPI and Hugging Face, and Phonon downloads its own once, from Hugging Face; they and the local video voice send your text nowhere.",
  },
  {
    what: "Video answers",
    body: "Only when you set them up. The setup downloads the explaincast skill from GitHub, its recording tools (through Homebrew and npm on a Mac; from nodejs.org, GitHub and npm on Linux and Windows), Playwright's Chromium, with the system libraries it needs from your Linux distribution, and a voice model from Hugging Face. After that, the app asks GitHub's API at launch and every 24 hours, without your account, whether the skill has a newer version, and replaces the copy it downloaded, unless you changed it.",
  },
  {
    what: "Your other devices",
    body: "Paired computers, servers and phones connect directly. When both sides run a current lpm, the link is encrypted and pinned to each machine's identity.",
  },
  {
    what: "Built-in Tailscale",
    body: "Only if you sign in to Tailscale in lpm. Then it joins your tailnet through Tailscale's servers, under your own Tailscale account.",
  },
  {
    what: "Gmail",
    body: "Only if you connect a Gmail account in Settings › Mail accounts. While an automation starts when an email arrives, the desktop app holds one encrypted connection to Gmail's mail server, signed in with the app password you made, which stays in your computer's secret store. What it reads for a run goes only to that run on your computer. While you write such an automation, or test it with lpm automations test-check, the app also searches the last 30 days of your mail and shows you the sender, subject and date of what would start it, on your computer or on the paired phone or computer you're using. Neither marks anything as read.",
  },
  {
    what: "Linear",
    body: "Only if you paste a Linear API key into an automation that starts on Linear issues. While one does, the desktop app asks Linear's API for new issues every two minutes with that key, which stays in your computer's secret store. What it reads goes only to the automation's run on your computer.",
  },
  {
    what: "Telegram",
    body: "Only if you add a Telegram bot in Settings › Notifications. Automation results then go to your chat through Telegram's Bot API, and while one waits for your answer the desktop app asks Telegram for replies. The bot token stays in your computer's secret store.",
  },
  {
    what: "Push alerts",
    body: (
      <>
        Only if you pair{" "}
        <Link href={MOBILE_PATH} className={LINK}>
          a phone
        </Link>
        . Each alert is sealed on your computer with a key only it and your
        phone hold, then relayed through lpm&rsquo;s server to Apple or
        Google. They see that an alert went to your device, never what it
        says. A Lock Screen card your computer starts adds only its random
        id and the words &ldquo;Agents at work&rdquo;.
      </>
    ),
  },
  {
    what: "Shared tabs",
    body: (
      <>
        Only when you{" "}
        <Link href={SHARE_TERMINAL_PATH} className={LINK}>
          share a tab
        </Link>{" "}
        with someone&rsquo;s browser. It joins through lpm&rsquo;s relay,
        encrypted end to end between their browser and your computer.
      </>
    ),
  },
];

const OUTSIDE_THE_APP: Connection[] = [
  {
    what: "Uninstalling on Windows",
    body: "The uninstaller opens a page on lpm.cx that asks why you left. Nothing is sent unless you pick a reason and press Send.",
  },
  {
    what: "This website",
    body: (
      <>
        lpm.cx uses Google Analytics to count visits. The apps don&rsquo;t.
        Details are in the{" "}
        <Link href={PRIVACY_PATH} className={LINK}>
          privacy policy
        </Link>
        .
      </>
    ),
  },
];

export function NetworkList() {
  return (
    <div className="divide-y divide-gray-200 overflow-hidden rounded-2xl border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
      <NetworkGroup title="On its own" connections={ON_ITS_OWN} />
      <NetworkGroup title="Only when you use it or set it up" connections={WHEN_YOU_USE_IT} />
      <NetworkGroup title="Outside the app" connections={OUTSIDE_THE_APP} />
    </div>
  );
}
