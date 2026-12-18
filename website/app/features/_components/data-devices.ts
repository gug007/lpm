import {
  BellRing,
  Laptop,
  MessageSquareText,
  Server,
  Smartphone,
  SquareTerminal,
} from "lucide-react";
import { STATUS_AGENT_NAMES } from "@/lib/app-facts";
import {
  LINUX_HOST_PATH,
  MAC_MINI_PATH,
  SHARE_TERMINAL_PATH,
  SSH_TERMINAL_MAC_PATH,
} from "@/lib/links";
import type { FeatureArea } from "./feature-types";

export const DEVICES_AREA: FeatureArea = {
  id: "devices",
  title: "Drive projects on another computer, a server, or over SSH",
  description:
    "Work runs where the project lives, and lpm on your computer is the screen and keyboard. Machines connect to each other directly, not through a cloud relay.",
  highlights: [
    {
      icon: Laptop,
      title: "Connect computers",
      body: "Pair two computers running lpm and the other one's projects appear in your sidebar under its name. Start its services, use its terminals and agents, review its changes, and run its actions.",
      note: "The host turns on “Allow control” under + above your projects → Another computer. On Windows, that asks for a firewall permission the first time.",
      href: MAC_MINI_PATH,
      linkLabel: "Run Claude Code and Codex on a Mac mini",
    },
    {
      icon: Server,
      title: "A Linux host from one SSH string",
      body: "Type user@server and lpm installs itself there, pairs, and connects through SSH. Services and agents keep running on the server after your laptop closes.",
      href: LINUX_HOST_PATH,
      linkLabel: "Run agents on a server",
    },
    {
      icon: SquareTerminal,
      title: "SSH projects",
      body: `Add a project on any machine you can SSH into, picked from your SSH config or typed in. Its terminals, services, and actions run there, and ${STATUS_AGENT_NAMES} report their status back.`,
      note: "lpm itself isn't installed on the server. SSH projects can't be duplicated.",
      href: SSH_TERMINAL_MAC_PATH,
      linkLabel: "The SSH terminal",
    },
  ],
  features: [
    {
      title: "Share a tab with anyone",
      body: "Send a link to one terminal tab. People join from lpm or any browser, watch it live at your size, and type only once you switch them to Can type. You let each person in.",
      note: "Browsers join through lpm's relay, encrypted end to end between the browser and your computer.",
      href: SHARE_TERMINAL_PATH,
      linkLabel: "Share a terminal",
    },
    {
      title: "Pair the way that suits you",
      body: "Paste a one-time invite, type an address and code by hand, or tap a nearby computer and confirm the same 6-digit code on both screens.",
    },
    {
      title: "Pinned, revocable connections",
      body: "When both sides run a current lpm, connections are encrypted and pinned to each machine's identity, so a different machine at the same address is refused. Revoke any device at any time.",
    },
    {
      title: "Away from home with Tailscale",
      body: "Tailscale is built in. Set up Built-in Tailscale under + above your projects → Another computer, then sign in to it in lpm Link with the same account, and paired machines and your phone reach each other over your tailnet with no Tailscale app. Invites carry the tailnet address next to your LAN address.",
      note: "Already running the Tailscale app? Built-in Tailscale is optional, and lpm uses that address.",
      since: "0.6.14",
    },
    {
      title: "Sync to this computer",
      body: "Mirror a project from another computer into a local copy that follows its branch and uncommitted edits within seconds, so you can build and test it here.",
      note: "One-way: the other computer always wins.",
    },
    {
      title: "Config sync between computers",
      body: "Paired computers keep the same lpm settings, global config, global skills, and presets. You see what the first sync would change before it runs, a backup is kept, and one switch turns it off.",
      note: "Syncs lpm setup, never your source code.",
    },
    {
      title: "SSH port forwarding",
      body: "Ports your services declare forward to localhost automatically, and ports lpm spots on the server show up as one-click suggestions.",
    },
    {
      title: "SSH that reconnects",
      body: "SSH terminals keep their connection alive and reconnect on their own. A reconnect starts a fresh remote shell.",
      note: "On macOS and Linux, a project's terminals share one connection per host; on Windows each opens its own, which is slower.",
    },
    {
      title: "Files to remote terminals",
      body: "Drop or paste files into a terminal on another computer, a Linux host, or an SSH server, and lpm uploads them and pastes the remote path.",
    },
    {
      title: "Server alerts on your computer",
      body: "When an agent on a Linux host finishes or needs you, lpm plays the chime and shows the notification as if it ran locally.",
    },
    {
      title: "Manage Linux hosts",
      body: "See the lpm version on each host, update or reinstall it from the desktop app, install the agent skills there, or remove it.",
    },
    {
      title: "Remote folders in your editor",
      body: "Open an SSH project straight in VS Code, Cursor, or Windsurf through their remote SSH support.",
    },
    {
      title: "Take control",
      body: "A terminal open in several places is controlled from one at a time. Take control moves it to the window, computer, or phone you're on.",
    },
    {
      title: "Continue on another computer",
      body: "Move a Claude Code, Codex or OpenCode conversation to the same project on a paired computer from the tab's Continue on menu. lpm pauses the agent, carries the work in progress over, and the session picks up there. Bring it back the same way.",
      note: "Claude Code moves as it is; Codex and OpenCode continue from shared memory.",
      since: "0.7.63",
    },
  ],
};

export const IPHONE_AREA: FeatureArea = {
  id: "iphone",
  title: "Your terminals and agents, in your pocket",
  description:
    "The free lpm Link app for iPhone, iPad and Android mirrors terminals, sends prompts, and tells you when an agent needs you. Its Apple Watch app answers agents from your wrist. Everything still runs on your computer or Linux host.",
  highlights: [
    {
      icon: Smartphone,
      title: "Live terminals",
      body: "Open any terminal running on your computer and watch it live with 10,000 lines of scrollback. Tap to type into it, with extra keys for Esc, Tab, Ctrl-C, and the arrows.",
    },
    {
      icon: BellRing,
      title: "Push notifications",
      body: "Get a push when an agent waits for you, finishes, or errors, and optionally when automations run. Allow or Deny a Claude Code or Codex permission prompt or say what to do instead, pick an agent's choice, answer an automation's question, or Reply to a finished agent, right from the notification, on your phone or Apple Watch. Content is encrypted on your computer and only your phone can read it.",
      note: `Agent alerts come from ${STATUS_AGENT_NAMES}.`,
    },
    {
      icon: MessageSquareText,
      title: "A real prompt composer",
      body: "Multi-line prompts land as one message, with photos, files, / commands, and @ mentions. Drafts sync with the same terminal on your computer.",
    },
  ],
  features: [
    {
      title: "Agent status",
      body: "See each project's agents in the projects list as Needs you, Working, Done, or Problem, and open any of them with a tap.",
    },
    {
      title: "Start, stop, and run actions",
      body: "Start a project or a profile, toggle single services, read service logs, and run actions with their inputs and confirmations.",
    },
    {
      title: "Review and ship",
      body: "Review uncommitted diffs, commit chosen files with an AI-written message, pull, push, switch branches, and open a GitHub pull request.",
    },
    {
      title: "Ask an agent about a diff",
      body: "From any changed file, send an instruction plus that file's diff to an agent terminal.",
    },
    {
      title: "Copies from your phone",
      body: "Make 1 to 50 folder copies with an optional task in each, or hold down Send to fan one prompt out 2 to 10 ways.",
    },
    {
      title: "Automations on the go",
      body: "Create, edit, run, pause, and reply to automations, and read each run as a conversation.",
    },
    {
      title: "Usage, stats, notes, memory",
      body: "Check Claude and Codex plan limits and token stats, and read or write project notes and memory sessions.",
    },
    {
      title: "Easy pairing",
      body: "Scan a QR code, tap a nearby computer and match a code, or type the details in. Pair several computers and Linux servers and switch between them.",
    },
    {
      title: "Home and away",
      body: "Keep a home address and a Tailscale address for each machine; the app connects to whichever answers.",
      note: "Your computer has to be awake.",
    },
    {
      title: "Manage terminal tabs",
      body: "Open a new terminal, and rename, pin, reorder, or close tabs from your phone.",
      note: "Needs the lpm window open on your computer.",
    },
    {
      title: "lpm Link for Android",
      body: "The same app on Android, from Google Play: terminals, the composer, notifications, Git, automations and pairing.",
      note: "Android 8 or later.",
    },
    {
      title: "iPhone and iPad",
      body: "Runs on iPhone and iPad in portrait or landscape, with eight terminal themes and adjustable font size.",
    },
    {
      title: "Apple Watch",
      body: "See which agents and automations need you, Allow or Deny, pick a choice or reply, and start work with Talk. A complication and a Smart Stack widget show how many need you.",
      note: "watchOS 10 or later, with lpm Link on your iPhone nearby.",
    },
    {
      title: "Try the demo",
      body: "Explore sample projects, terminals, agents, and diffs before pairing anything.",
    },
  ],
};
