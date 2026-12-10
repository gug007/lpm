import type { ReactNode } from "react";
import { CommandBlock } from "@/components/command-block";
import { CodeBlock } from "@/components/config/code-block";
import { SectionHeader } from "@/components/section-header";

type Step = {
  title: string;
  body: ReactNode;
  commands?: string[];
  config?: string;
};

const CONFIG = `Host devbox
    HostName 203.0.113.10
    User deploy
    Port 2222
    IdentityFile ~/.ssh/id_ed25519`;

const STEPS: Step[] = [
  {
    title: "Connect",
    body: (
      <>
        Open Terminal and give ssh your user name and the server&apos;s name or
        IP address. The first time, it shows the server&apos;s key fingerprint
        and asks you to confirm it. <code className="text-xs">exit</code> ends
        the session.
      </>
    ),
    commands: ["ssh user@host"],
  },
  {
    title: "Use another port",
    body: (
      <>
        SSH uses port 22 unless you say otherwise. Add{" "}
        <code className="text-xs">-p</code> for a server listening elsewhere;{" "}
        <code className="text-xs">scp</code> spells it with a capital,{" "}
        <code className="text-xs">-P</code>.
      </>
    ),
    commands: ["ssh -p 2222 user@host"],
  },
  {
    title: "Save the host in ~/.ssh/config",
    body: (
      <>
        A <code className="text-xs">Host</code> entry keeps the address, user,
        port, and key under one name, so{" "}
        <code className="text-xs">ssh devbox</code> is the whole command.
      </>
    ),
    config: CONFIG,
  },
  {
    title: "Log in with a key, not a password",
    body: (
      <>
        Make a key pair, then add the contents of{" "}
        <code className="text-xs">~/.ssh/id_ed25519.pub</code> to{" "}
        <code className="text-xs">~/.ssh/authorized_keys</code> on the server.
      </>
    ),
    commands: ["ssh-keygen -t ed25519"],
  },
  {
    title: "Reach a remote port from your Mac",
    body: (
      <>
        While this runs, <code className="text-xs">localhost:3000</code> on
        your Mac reaches port 3000 on the server.
      </>
    ),
    commands: ["ssh -L 3000:localhost:3000 devbox"],
  },
  {
    title: "Let other computers SSH into your Mac",
    body: (
      <>
        Turn on Remote Login in System Settings → General → Sharing. The info
        button (ⓘ) beside it shows the exact{" "}
        <code className="text-xs">ssh</code> command for this Mac. Your own ssh
        works without it; this only lets others in.
      </>
    ),
  },
];

export default function HowToSsh() {
  return (
    <section className="py-16 sm:py-20">
      <div className="max-w-3xl mx-auto px-6">
        <SectionHeader
          eyebrow="SSH on a Mac"
          title="How to SSH from the Mac terminal"
          description="macOS includes the OpenSSH client, so these work in Terminal with nothing to install, and in any lpm terminal."
          className="mb-10"
        />
        <ol className="space-y-6 rounded-2xl border border-gray-200 bg-gray-50/70 p-6 sm:p-8 dark:border-gray-800 dark:bg-white/[0.025]">
          {STEPS.map(({ title, body, commands, config }, i) => (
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
                {commands && (
                  <div className="mt-2.5 space-y-1.5">
                    {commands.map((command) => (
                      <CommandBlock key={command}>{command}</CommandBlock>
                    ))}
                  </div>
                )}
                {config && (
                  <div className="mt-2.5 [&>div]:mb-0">
                    <CodeBlock filename="~/.ssh/config">{config}</CodeBlock>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
          <strong className="font-semibold text-gray-900 dark:text-gray-100">
            Where lpm comes in:
          </strong>{" "}
          an SSH project asks for the same things: Host, User, Port (blank means
          22), and an identity file (blank uses ssh-agent and your{" "}
          <code className="text-xs">~/.ssh/config</code>). Pick a host from that
          config and lpm fills them in, then connects with the ssh on your Mac.
          The Ports popover takes the place of{" "}
          <code className="text-xs">ssh -L</code>, and the project&apos;s
          services, terminals, and agents run on the server in the same sidebar
          as your local projects.
        </p>
      </div>
    </section>
  );
}
