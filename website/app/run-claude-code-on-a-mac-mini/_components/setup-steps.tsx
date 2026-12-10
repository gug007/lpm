import type { ReactNode } from "react";
import { CODE } from "@/components/prose";

export type SetupStep = {
  title: string;
  body: ReactNode;
  filename?: string;
  code?: ReactNode;
};

const linkClass =
  "font-medium text-gray-900 underline decoration-gray-300 underline-offset-4 hover:decoration-gray-900 dark:text-gray-100 dark:decoration-gray-700 dark:hover:decoration-gray-100";

const setting = (name: string) => (
  <strong className="font-medium text-gray-900 dark:text-gray-100">
    {name}
  </strong>
);

const cmd = (text: string) => <code className={CODE}>{text}</code>;

export const SETUP_STEPS: SetupStep[] = [
  {
    title: "Install Claude Code and Codex",
    body: (
      <>
        Open Terminal on the Mac mini and run Anthropic&rsquo;s and
        OpenAI&rsquo;s own installers. Claude Code installed this way updates
        itself in the background, which suits a Mac you rarely sit at. With
        Homebrew, {cmd("brew install --cask claude-code")} and{" "}
        {cmd("brew install --cask codex")} work too.
      </>
    ),
    filename: "Terminal on the Mac mini",
    code: (
      <>
        curl -fsSL https://claude.ai/install.sh | bash{"\n"}
        curl -fsSL https://chatgpt.com/codex/install.sh | sh
      </>
    ),
  },
  {
    title: "Sign in once",
    body: (
      <>
        Run each one in a project folder and follow its prompts. Claude Code
        signs in through the browser and needs a Pro, Max, Ultra, Team,
        Enterprise or Console account. Codex offers Sign in with ChatGPT or an
        API key. When the Mac mini has no screen,{" "}
        {cmd("codex login --device-auth")} signs Codex in with a one-time code,
        once device code login is on in your ChatGPT security settings. From
        your laptop, lpm can also run the Claude sign-in in a terminal on the
        Mac mini.
      </>
    ),
    filename: "Terminal on the Mac mini",
    code: (
      <>
        cd ~/my-project{"\n"}
        claude{"\n"}
        codex
      </>
    ),
  },
  {
    title: "Stop it sleeping",
    body: (
      <>
        In System Settings → Energy, turn on{" "}
        {setting("Prevent automatic sleeping when the display is off")}. To
        hold it awake only while one session runs, start the agent through{" "}
        {cmd("caffeinate -i")}, which keeps the Mac from idle sleep until that
        command exits. In lpm, the {setting("Keep awake")} menu at the bottom
        of the sidebar does it without a terminal: While agents work, For a set
        time, or Until I turn it off, set on the Mac mini itself, from your
        laptop&rsquo;s sidebar, or from lpm Link.
      </>
    ),
    filename: "Terminal on the Mac mini",
    code: "caffeinate -i claude",
  },
  {
    title: "Have it come back on its own",
    body: (
      <>
        Also in Energy, turn on{" "}
        {setting("Start up automatically after a power failure")}, or on a Mac
        that shows {setting("Start up when power is connected")}, choose After
        power failure. lpm opens at login; if it doesn&rsquo;t, turn on Open at
        login in lpm&rsquo;s Settings → General. Login items wait for someone to
        log in, so a restarted Mac mini sits at the login window until you sign
        in, unless automatic login is on, which needs FileVault off.
      </>
    ),
  },
  {
    title: "Reach it from your laptop",
    body: (
      <>
        The plain way: turn on {setting("Remote Login")} in System Settings →
        General → Sharing, ssh in, and start the agent inside tmux (
        {cmd("brew install tmux")}) so it outlives the connection. With lpm on
        both Macs,{" "}
        <a href="#pair" className={linkClass}>
          pair them once
        </a>{" "}
        instead: the Mac mini&rsquo;s projects join your laptop&rsquo;s
        sidebar, and its sessions show Done or Needs you there, or on{" "}
        <a href="#phone" className={linkClass}>
          your phone
        </a>
        . Away from home, use Tailscale either way.
      </>
    ),
    filename: "From your laptop",
    code: (
      <>
        ssh you@your-mac-mini.local{"\n"}
        tmux new -s agent{"\n"}
        claude{"\n"}
        {"# Ctrl+B then D to detach, tmux attach -t agent to come back"}
      </>
    ),
  },
];
