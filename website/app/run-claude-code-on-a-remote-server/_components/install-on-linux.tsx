import type { ReactNode } from "react";
import { CodeBlock } from "@/components/config/code-block";
import { SectionHeader } from "@/components/section-header";

const LINK =
  "font-medium text-gray-900 underline decoration-gray-300 underline-offset-4 hover:decoration-gray-900 dark:text-gray-100 dark:decoration-gray-700 dark:hover:decoration-gray-100";

const CODE = "font-mono text-[0.9em]";

type Step = {
  title: string;
  body: ReactNode;
  filename: string;
  code: ReactNode;
};

const STEPS: Step[] = [
  {
    title: "Connect to the server",
    body: "Any Linux box you can reach over SSH works: a VPS, a home server, a spare desktop.",
    filename: "On your computer",
    code: "ssh user@your-server",
  },
  {
    title: "Install Claude Code, Codex, or both",
    body: (
      <>
        Anthropic&rsquo;s installer needs no Node.js. Claude Code supports
        Ubuntu 20.04 or newer, Debian 10 or newer and Alpine 3.19 or newer, on
        x64 or ARM64, with at least 4 GB of memory. Open a new shell afterwards:{" "}
        <code className={CODE}>claude --version</code> should print a version
        number. Rather use a package manager? Anthropic also publishes a
        signed apt repository with a{" "}
        <code className={CODE}>claude-code</code> package, set up in{" "}
        <a
          href="https://code.claude.com/docs/en/setup"
          target="_blank"
          rel="noopener noreferrer"
          className={LINK}
        >
          its setup guide
        </a>
        , and Codex installs with{" "}
        <code className={CODE}>npm install -g @openai/codex</code> too.
      </>
    ),
    filename: "On the server",
    code: (
      <>
        curl -fsSL https://claude.ai/install.sh | bash{"\n"}
        curl -fsSL https://chatgpt.com/codex/install.sh | sh
      </>
    ),
  },
  {
    title: "Sign in",
    body: (
      <>
        Start the agent in your project folder and follow its sign-in prompts.
        A server has no browser, so open Claude Code&rsquo;s sign-in link on
        your own computer, and if the page shows a code, paste it back into
        the terminal. For Codex,{" "}
        <code className={CODE}>codex login --device-auth</code> gives you a
        link and a one-time code instead, once device code login is turned on
        in your ChatGPT security settings. With{" "}
        <code className={CODE}>ANTHROPIC_API_KEY</code> set in the
        server&rsquo;s environment, Claude Code offers to use that key.
      </>
    ),
    filename: "On the server",
    code: (
      <>
        cd ~/my-project{"\n"}
        claude{"\n"}
        {"codex login --device-auth   # Codex, on a machine with no browser"}
      </>
    ),
  },
  {
    title: "Keep it running after you disconnect",
    body: "A plain SSH session takes the agent down with it. Start the agent inside tmux, or add the server to lpm and skip this step: terminals you open there belong to the server, not to your connection.",
    filename: "On the server",
    code: (
      <>
        tmux new -s agent{"\n"}
        claude{"\n"}
        {"# Ctrl+B then D to detach, tmux attach -t agent to come back"}
      </>
    ),
  },
];

export default function InstallOnLinux() {
  return (
    <section id="install" className="py-16 sm:py-20">
      <div className="max-w-3xl mx-auto px-6">
        <SectionHeader
          eyebrow="Install"
          title="How to install Claude Code and Codex on a Linux server"
          description="Both are command-line tools, so a server with no screen is enough. On a fresh Ubuntu or Debian server it takes four steps."
        />
        <ol className="space-y-8">
          {STEPS.map(({ title, body, filename, code }, i) => (
            <li key={title}>
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                <span className="mr-2 tabular-nums text-gray-400 dark:text-gray-500">
                  {i + 1}.
                </span>
                {title}
              </h3>
              <p className="mt-2 mb-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {body}
              </p>
              <CodeBlock filename={filename}>{code}</CodeBlock>
            </li>
          ))}
        </ol>
        <p className="mt-8 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
          That gets you an agent in a shell. The rest of this page is about what
          a shell leaves out: the project&rsquo;s services and ports, the diff
          the agent wrote, and a badge on your Mac when it needs an answer.
        </p>
      </div>
    </section>
  );
}
