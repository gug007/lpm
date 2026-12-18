import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { SectionHeader } from "@/components/section-header";
import { MAC_MINI_PATH } from "@/lib/links";

type FaqItem = {
  question: string;
  answer: string;
  link?: { href: string; label: string };
};

export const FAQ_ITEMS: FaqItem[] = [
  {
    question:
      "How do I keep Claude Code running in a persistent session on a remote server?",
    answer:
      "Run it inside something that outlives your SSH connection. The classic way is tmux: run tmux new -s agent on the server, start claude inside it, detach with Ctrl+B then D, and run tmux attach -t agent to come back. Anthropic's docs give the same advice for a Claude Code session on a remote machine. If the process stopped anyway, claude --continue reopens the last conversation in that folder, and claude --resume picks one by ID or name. Claude Code's background sessions, started with claude --bg, also keep working with no terminal attached. With the server added to lpm, a terminal you open there belongs to the server rather than to your connection, so the agent keeps running without a multiplexer and lpm reattaches to it when you reconnect.",
  },
  {
    question: "Can Claude Code run on a remote server?",
    answer:
      "Yes. Claude Code is a command-line tool, so it runs on any Linux box you can get a shell on — you sign in on that machine and start it in a terminal there. What a plain SSH session does not give you is the rest of the environment: the project's services, the ports they came up on, the diff of what changed, or any signal on your laptop that the agent is waiting for you. Adding the server to lpm as a Linux host gives you the agent and that context in one window on your Mac.",
  },
  {
    question: "Is there Claude Code for Linux?",
    answer:
      "Yes. Claude Code runs on Ubuntu 20.04 or newer, Debian 10 or newer and Alpine 3.19 or newer, on x64 or ARM64, with at least 4 GB of memory. Install it with curl -fsSL https://claude.ai/install.sh | bash, or from Anthropic's signed apt repository on Debian and Ubuntu. Codex runs on Linux as well and installs with curl -fsSL https://chatgpt.com/codex/install.sh | sh. Both are command-line tools, so a server with no screen is enough.",
  },
  {
    question: "How do I run Codex CLI on a remote server?",
    answer:
      "The same way as Claude Code. On the server, install it with curl -fsSL https://chatgpt.com/codex/install.sh | sh or npm install -g @openai/codex, sign in with codex login --device-auth, which gives you a link and a one-time code to finish in a browser on any device, and run codex in your project folder. Start it inside tmux so it survives your SSH connection; if it stopped anyway, codex resume --last reopens the last chat in that folder. With the server added to lpm, Codex runs in a terminal that belongs to the server, and its tab resumes the conversation when you reopen the project after a reboot.",
  },
  {
    question: "How do I install Claude Code on a remote server?",
    answer:
      "SSH into the server and run Anthropic's installer: curl -fsSL https://claude.ai/install.sh | bash. Then change into your project folder, run claude, and follow the sign-in prompts, opening the sign-in link on your own computer since the server has no browser. To keep it running after you disconnect, start it inside tmux, or add the server to lpm so its terminals outlive your connection.",
  },
  {
    question: "Can I self-host Claude Code?",
    answer:
      "Claude Code itself already runs on your own machine. It is a command-line tool, so installing it on a server you own is the usual way to self-host it, while the model is reached over the network through your Claude plan or an API key. Anthropic also offers self-hosted environments, in public beta on Team and Enterprise plans, which run Claude Code's cloud sessions on your organization's own infrastructure. lpm is for the first case: a Linux server you own, added from your Mac, with its projects, services and agents in your sidebar.",
  },
  {
    question: "Does Claude Code Remote Control work on a Linux server?",
    answer:
      "Yes, as long as the claude process keeps running there. Remote Control, started with claude remote-control or /remote-control inside a session, lets you steer a session from claude.ai/code or the Claude app, but the session itself stays on the machine that started it. On a remote machine, Anthropic's docs say to start it inside tmux or screen so it survives your SSH connection, and started in an lpm terminal on a server it keeps running without one. It needs a Pro, Max, Ultra, Team or Enterprise plan rather than an API key. If it keeps disconnecting: in server mode, Claude Code gives up after roughly 10 minutes without a network and the process exits, while an interactive session keeps retrying and reconnects when the network returns.",
  },
  {
    question: "How do I keep Claude Code running when I close my MacBook?",
    answer:
      "Move the run off the MacBook. Anything started on your laptop stops when the laptop sleeps, so the durable answer is to run the agent on a machine that stays awake and treat your Mac as the screen for it. In lpm you add a Linux server under + above your projects → Server, start the agent in a terminal on that server, and close the lid — the connection drops, the agent does not. Reopen lpm and it reattaches to the same running session instead of starting a new one. The machine that stays awake can also be a Mac mini you already own, paired with your MacBook instead of reached over SSH, with Claude Code and Codex running there.",
    link: { href: MAC_MINI_PATH, label: "Run Claude Code and Codex on a Mac mini" },
  },
  {
    question: "Do I need tmux to keep an agent alive over SSH?",
    answer:
      "No. A terminal you start on a Linux host is owned by lpm on that server, not by your SSH connection, so it survives your Mac disconnecting, sleeping, or quitting — you do not have to remember a multiplexer before every long run. A project's services work the same way: lpm keeps them in its own persistent sessions on the server, so there is no multiplexer to install and nothing to attach to by hand.",
  },
  {
    question:
      "What happens to the agent when my Wi-Fi drops or I change networks?",
    answer:
      "Nothing happens to the agent. The connection between your Mac and the server drops and lpm reconnects on its own within seconds, bringing its SSH tunnel back up first. When it reconnects it replays the recent output of each terminal, so you see what the agent did while you were away. lpm also distinguishes a dead tunnel from a dead server, so you are not sent to look at the wrong machine.",
  },
  {
    question: "Which Linux servers are supported?",
    answer:
      "Ubuntu 22.04 or newer, or a Debian release with the same glibc, on x86_64 (amd64). The installer checks the glibc version before it changes anything and uses apt to pull in what the app needs. The bundle is built for amd64 only, so ARM servers such as Graviton, Ampere, or a Raspberry Pi are not supported yet. On a distribution without apt, install the runtime libraries yourself, run the installer with --no-deps on the server, then add the host from your Mac with the install box unticked. Containers without systemd work too: the installer sets up an lpm-host supervisor instead of a service.",
  },
  {
    question: "Do I have to install anything on the server myself?",
    answer:
      "lpm installs itself, including the system packages it needs and, on a systemd server, a service that starts it on boot. Your own toolchain is still yours: Node for your project and the agent CLIs you want to run there are not installed for you, because lpm does not guess at your stack. Install them once on the server and every project on it can use them.",
  },
  {
    question:
      "How do I sign into Claude Code or Codex on a server with no browser?",
    answer:
      "Open a terminal on the server from lpm and run the CLI's own sign-in there. Claude Code gives you a sign-in link to open in a browser on any computer, and if that page shows a code, you paste it back into the terminal. For Codex, codex login --device-auth gives you a link and a one-time code, once device code login is turned on in your ChatGPT security settings. An API key works too, and is often the better choice for a box you share, since it survives the machine being rebuilt: set ANTHROPIC_API_KEY in the server's environment for Claude Code, or pipe one into codex login --with-api-key for Codex.",
  },
  {
    question: "Does my Mac have to stay online for the server to keep working?",
    answer:
      "No. Once a terminal is started on the Linux host, the work belongs to that machine. Your Mac being asleep, offline, or shut down only means nobody is watching. When you come back, lpm reconnects and adopts the sessions that are still alive.",
  },
  {
    question: "Can I connect more than one Linux server?",
    answer:
      "Yes. Add as many as you like — each gets its own section in the sidebar with its own projects, its own connection status, and its own version line, and you can switch between them and your local projects in the same window.",
  },
  {
    question: "Does adding a Linux host expose anything to the internet?",
    answer:
      "No. The server keeps listening only to itself, and lpm reaches it by forwarding that port over the SSH connection you already had, so no new port is opened and no firewall rule changes. The pairing secret travels over that same SSH channel, and the server's certificate fingerprint is pinned at pairing: if the identity ever changes, lpm refuses to connect rather than falling back. The one exception is a phone: pairing lpm Link with the server turns on phone access there, which listens on the server's network interfaces, so reach a public server over a tailnet or limit that port with a firewall.",
  },
  {
    question: "Can I run several agents on one server at the same time?",
    answer:
      "Yes. Open a terminal per agent, or duplicate the project into copies and queue the same prompt in each. Both the copying and the running happen on the server, so a fan-out that would have pinned your laptop's fans costs you nothing locally — the limit is the server's cores and how many diffs you are willing to read.",
  },
  {
    question: "Can I check on a server agent from my phone?",
    answer:
      "Yes. Pair the lpm Link phone app with the server itself: right-click the server in your Mac's sidebar and choose Pair a phone, or run lpm mobile pair on the server and scan the QR code it prints. The phone then connects straight to the server, so it works while your Mac is off, and the app switches between your Mac and the server from its title menu. The phone needs a route to the server, such as a Tailscale tailnet.",
  },
  {
    question: "Can I send a screenshot or file to an agent on the server?",
    answer:
      "Yes. Drag or paste a file onto a terminal of a server project and lpm uploads it to the server, up to 1 GB per file, and pastes its path on the server so the agent can read it.",
  },
  {
    question: "How much does a VPS for running Claude Code cost?",
    answer:
      "It depends on the provider. lpm plus a project's services is comfortable on a 2 GB / 2 vCPU box, which is usually one of a provider's smaller plans. A spare desktop, a home server, or an old workstation on your own network does the same job for the price of the electricity. lpm does not care where the machine came from, only that you can SSH into it as root or as a user who can use sudo.",
  },
  {
    question: "Is there a Linux version of the lpm app?",
    answer:
      "Yes, in beta: alongside macOS there is a desktop app for Windows 11 (x64) and for 64-bit x86 Linux as new as Ubuntu 22.04, as a .deb, .rpm or AppImage. This page is about the other way lpm runs on Linux, as a host: the same lpm runs on a server without a screen and is driven from the desktop app on your laptop, whether that is a Mac, a Windows PC or a Linux machine.",
  },
];

export default function Faq() {
  return (
    <section className="py-20 sm:py-24">
      <div className="max-w-3xl mx-auto px-6">
        <SectionHeader
          eyebrow="FAQ"
          title="Running agents on a server, answered"
        />
        <ul className="space-y-3">
          {FAQ_ITEMS.map(({ question, answer, link }) => (
            <li key={question}>
              <details className="group rounded-2xl border border-gray-200 transition-colors duration-200 open:border-gray-300 open:bg-gray-50/50 hover:border-gray-300 dark:border-gray-800 dark:open:border-gray-700 dark:open:bg-white/[0.02] dark:hover:border-gray-700">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-semibold text-gray-900 [&::-webkit-details-marker]:hidden dark:text-gray-100">
                  <span>{question}</span>
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-gray-500 transition-transform duration-200 group-open:rotate-180 dark:text-gray-400"
                    aria-hidden
                  />
                </summary>
                <p className="px-5 pb-4 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
                  {answer}
                  {link && (
                    <>
                      {" "}
                      <Link
                        href={link.href}
                        className="font-medium text-gray-900 underline decoration-gray-300 underline-offset-4 hover:decoration-gray-900 dark:text-gray-100 dark:decoration-gray-700 dark:hover:decoration-gray-100"
                      >
                        {link.label}
                      </Link>
                    </>
                  )}
                </p>
              </details>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
