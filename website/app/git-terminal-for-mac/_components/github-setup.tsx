import type { ReactNode } from "react";
import { CommandBlock } from "@/components/command-block";
import { LINK } from "@/components/prose";
import { SectionHeader } from "@/components/section-header";

type Step = {
  title: string;
  body: ReactNode;
  commands: string[];
};

const STEPS: Step[] = [
  {
    title: "Install Git",
    body: (
      <>
        On a Mac, Git comes with Apple&apos;s Command Line Tools. Typing{" "}
        <code className="text-xs">git --version</code> without them offers the
        same installer. For a newer Git than Apple&apos;s, use{" "}
        <code className="text-xs">brew install git</code>.
      </>
    ),
    commands: ["xcode-select --install"],
  },
  {
    title: "Tell Git who you are",
    body: "Every commit carries this name and email.",
    commands: [
      'git config --global user.name "Your Name"',
      'git config --global user.email "you@example.com"',
    ],
  },
  {
    title: "Install the GitHub CLI",
    body: (
      <>
        With Homebrew. The{" "}
        <a
          href="https://cli.github.com"
          target="_blank"
          rel="noopener noreferrer"
          className={LINK}
        >
          GitHub CLI site
        </a>{" "}
        lists the other ways in.
      </>
    ),
    commands: ["brew install gh"],
  },
  {
    title: "Sign in to GitHub",
    body: (
      <>
        It signs you in through the browser and keeps the token in your
        Keychain. Choose HTTPS and say yes to authenticating Git with your
        GitHub credentials, and <code className="text-xs">git push</code> stops
        asking for a password. Choose SSH and it offers to upload your key.
      </>
    ),
    commands: ["gh auth login"],
  },
  {
    title: "Clone, branch, commit, push, open a PR",
    body: "The everyday loop, all from the terminal.",
    commands: [
      "gh repo clone owner/repo",
      "git switch -c my-change",
      'git add -A && git commit -m "Describe the change"',
      "git push -u origin my-change",
      "gh pr create",
    ],
  },
];

export default function GithubSetup() {
  return (
    <section className="py-16 sm:py-20">
      <div className="max-w-3xl mx-auto px-6">
        <SectionHeader
          eyebrow="Git and GitHub on a Mac"
          title="How to use Git and GitHub from the Mac terminal"
          description="Five steps in Terminal or any lpm shell pane. lpm uses the same git and gh, so you set them up once."
          className="mb-10"
        />
        <ol className="space-y-6 rounded-2xl border border-gray-200 bg-gray-50/70 p-6 sm:p-8 dark:border-gray-800 dark:bg-white/[0.025]">
          {STEPS.map(({ title, body, commands }, i) => (
            <li key={title} className="flex gap-4">
              <span
                aria-hidden
                className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-900 text-xs font-bold text-white dark:bg-white dark:text-gray-900"
              >
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                  {title}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                  {body}
                </p>
                <div className="mt-2.5 space-y-1.5">
                  {commands.map((command) => (
                    <CommandBlock key={command}>{command}</CommandBlock>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
          <strong className="font-semibold text-gray-900 dark:text-gray-100">
            Where lpm comes in:
          </strong>{" "}
          its shell panes run that same git and gh, with your Keychain, SSH keys
          and aliases, next to your running dev servers. When you&apos;d rather
          click, the Git bar reviews the diff, drafts the commit message with
          AI, and opens the PR through the gh you just signed in; if gh is
          missing, the
          PR dialog says so and names <code className="text-xs">gh auth login</code>.
          Once the PR is open, the footer shows its number, state and checks,
          and you can merge it from there.
        </p>
      </div>
    </section>
  );
}
