import type { ReactNode } from "react";
import { CodeBlock } from "@/components/config/code-block";
import { DocLink } from "@/components/config/doc-link";
import { Section } from "@/components/config/section";
import { InstallStepsList } from "@/components/install-steps-list";
import { CODE, P } from "@/components/prose";
import { docsPath } from "@/lib/docs-pages";
import type { InstallStep } from "@/lib/install-steps";
import { DocsHeading } from "../docs-heading";
import { GuideList } from "../guide-list";
import { GuideMore } from "../guide-more";
import { REFERENCE_LIST } from "../reference-styles";

const PARTS: { conductor: string; lpm: ReactNode }[] = [
  {
    conductor: "Workspace",
    lpm: "A project in lpm's sidebar. New ones are lpm worktrees or copies.",
  },
  {
    conductor: "Run button actions",
    lpm: "Services, which Start runs together, and actions for commands that finish.",
  },
  {
    conductor: "Setup script",
    lpm: "Install dependencies in the New worktree dialog, and an action for anything else.",
  },
  {
    conductor: "Files to copy",
    lpm: "Bring ignored files, in the same dialog.",
  },
  {
    conductor: "CONDUCTOR_PORT",
    lpm: "PORT for each service, once Give each worktree its own ports is on. Until then, the port your app uses, written into its command.",
  },
  {
    conductor: "Archive script",
    lpm: "An action you click before you delete the worktree.",
  },
  {
    conductor: "Chats",
    lpm: (
      <>
        Claude Code, Codex or any other agent in a tab, with its status in the
        sidebar. See{" "}
        <DocLink href={docsPath("agents")}>Agents and status</DocLink>.
      </>
    ),
  },
  {
    conductor: "Diff viewer and pull requests",
    lpm: (
      <>
        <DocLink href={docsPath("review-and-git")}>Review and Git</DocLink>,
        from the diff to the merge.
      </>
    ),
  },
  {
    conductor: "iPhone app",
    lpm: (
      <>
        <DocLink href={docsPath("phone")}>lpm Link</DocLink>, on iPhone, iPad
        and Android.
      </>
    ),
  },
];

const OPEN: InstallStep[] = [
  {
    text: "Stop anything you started from Conductor's Run button, so its ports are free.",
  },
  {
    text: "In lpm, click + above your projects, choose Local folder, and pick the repository's original checkout. lpm reads its files and lists the dev servers it found.",
  },
  {
    text: "To go on with a workspace's branch, open ~/conductor/workspaces/<repo> in Finder, select the workspace folders and drag them onto lpm's sidebar. Each one becomes a project named after its folder. Drop them on a sidebar folder to keep them together.",
  },
  {
    text: "Click Start on a project to run its dev servers, then Claude or Codex in its header to start an agent there.",
  },
];

const RUN_EXAMPLE = `services:
  web:
    cmd: pnpm dev --port 3000   # was --port $CONDUCTOR_PORT
    port: 3000
  worker: pnpm worker
actions:
  test: pnpm test
`;

export function ConductorGuide() {
  return (
    <Section
      title="Move from Conductor"
      description="A Conductor workspace is an ordinary Git worktree, so lpm can open it where it is. Your setup script and Run actions become a few lines of lpm config, and Conductor keeps working while you try lpm."
    >
      <DocsHeading id="parts">What each part becomes</DocsHeading>
      <dl className={REFERENCE_LIST}>
        {PARTS.map(({ conductor, lpm }) => (
          <div
            key={conductor}
            className="grid gap-1 px-4 py-2.5 md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] md:gap-5"
          >
            <dt className="min-w-0 break-words font-medium leading-relaxed text-gray-900 dark:text-gray-100">
              {conductor}
            </dt>
            <dd className="min-w-0 leading-relaxed text-gray-600 dark:text-gray-400">
              {lpm}
            </dd>
          </div>
        ))}
      </dl>

      <DocsHeading id="open">Open your workspaces</DocsHeading>
      <p className={`mb-4 ${P}`}>
        Conductor keeps its workspaces in{" "}
        <code className={CODE}>~/conductor/workspaces</code>, one folder per
        repository, apart from the checkout you first added, which it calls the
        project root.
      </p>
      <InstallStepsList steps={OPEN} />
      <p className={`mt-4 ${P}`}>
        lpm keeps each project&rsquo;s setup in its own file in{" "}
        <code className={CODE}>~/.lpm/projects</code>, so adding a folder
        writes nothing into it. Conductor still has the same workspaces, and
        you can go back to it at any time.
      </p>

      <DocsHeading id="scripts">Bring your scripts across</DocsHeading>
      <p className={P}>
        In Conductor, open Settings, select the repository, and look at its
        Scripts and Actions tabs. A repository set up with an older version may
        keep them in <code className={CODE}>conductor.json</code>{" "}at its root
        instead. Then check what lpm already found: it reads the folder&rsquo;s
        files when you add it, so you may only need what it missed. See{" "}
        <DocLink href={docsPath("detection")}>Service detection</DocLink>.
      </p>

      <DocsHeading id="run" level={3}>
        Run actions become services
      </DocsHeading>
      <p className={`mb-4 ${P}`}>
        A command that keeps running, such as a dev server or a worker, becomes
        a service: Start runs every service together, each in its own tab. A
        command that finishes, such as tests, becomes an action, a button in
        the project&rsquo;s header.
      </p>
      <CodeBlock filename=".lpm.yml">{RUN_EXAMPLE}</CodeBlock>
      <p className={P}>
        Open the project&rsquo;s config in lpm and add them under Shared,
        which saves this <code className={CODE}>.lpm.yml</code>{" "}in the
        repository so your teammates get it too, or under This project to keep
        them to yourself. See{" "}
        <DocLink href={docsPath("editor")}>Editing in the app</DocLink>. Or
        paste your Conductor scripts into Claude Code or Codex in the project
        and{" "}
        <DocLink href={docsPath("ask-your-agent")}>ask it</DocLink>{" "}to write
        the config.
      </p>

      <DocsHeading id="setup" level={3}>
        The setup script moves to Advanced
      </DocsHeading>
      <p className={`mb-4 ${P}`}>
        Paste it under Advanced &rsaquo; Setup script in the New worktree
        dialog, and an archive script under Cleanup script. They run for every
        copy and worktree of the project. Two things are options there, so your
        script can leave them out:
      </p>
      <GuideList
        items={[
          <>
            Install dependencies installs them in each new worktree, in place
            of a line such as <code className={CODE}>pnpm install</code>.
          </>,
          <>
            Bring ignored files brings the files Git leaves out of a worktree,
            the job of Files to copy and of a line such as{" "}
            <code className={CODE}>cp &quot;$CONDUCTOR_ROOT_PATH/.env&quot; .env</code>.
            lpm ticks .env files, .local overrides and keys for you and
            remembers your choice for the project. Copy gives each worktree its
            own file; Link points them all at the original&rsquo;s.
          </>,
          <>
            To share both scripts with your team, put them in the repo&rsquo;s{" "}
            <code className={CODE}>.lpm.yml</code>{" "}as{" "}
            <code className={CODE}>copySetup</code>{" "}and{" "}
            <code className={CODE}>copyCleanup</code>. lpm asks before it runs
            a script that came with a repo.
          </>,
        ]}
      />
      <p className={`mt-4 ${P}`}>
        lpm doesn&rsquo;t read <code className={CODE}>.worktreeinclude</code>:
        tick the files once, and lpm saves them as{" "}
        <code className={CODE}>worktreeFiles</code>{" "}in the project&rsquo;s
        file. A copy made with Duplicate needs neither, since it brings
        your .env files and node_modules along.
      </p>

      <DocsHeading id="ports" level={3}>
        Ports
      </DocsHeading>
      <p className={P}>
        lpm sets no <code className={CODE}>CONDUCTOR_</code>{" "}variables and
        doesn&rsquo;t give each worktree a range of ports. Out of the box,
        write the port your app uses into its command, as above, and run one
        worktree at a time. To run several at once, turn on Give each worktree
        its own ports under Options in the New worktree dialog: worktree 1 runs{" "}
        <code className={CODE}>web</code>{" "}on 3100 where the original uses
        3000, worktree 2 on 3200, and each service starts with its port as{" "}
        <code className={CODE}>PORT</code>. Write{" "}
        <code className={CODE}>--port $PORT</code>{" "}where you had{" "}
        <code className={CODE}>--port $CONDUCTOR_PORT</code>; a command that
        keeps <code className={CODE}>3000</code>{" "}starts every worktree on
        3000. A service&rsquo;s <code className={CODE}>port</code>{" "}is also a
        check: lpm flags a clash before it starts anything.
      </p>

      <DocsHeading id="archive" level={3}>
        The archive script
      </DocsHeading>
      <p className={P}>
        lpm has no archive script. If yours cleans up something outside the
        folder, make it an action and click it before you delete the worktree.
        Deleting a worktree in lpm also deletes its branch, so push anything
        you want to keep.
      </p>

      <DocsHeading id="new-work">Start new work in lpm</DocsHeading>
      <p className={P}>
        For the next task, right-click the project and choose New worktree, or
        Duplicate for a full copy. Make as many as you need, give each an agent
        prompt to start with, and the sidebar shows which agent is working,
        which needs you and which is done. See{" "}
        <DocLink href={docsPath("copies-and-worktrees")}>
          Copies and worktrees
        </DocLink>
        .
      </p>

      <DocsHeading id="good-to-know">Good to know</DocsHeading>
      <GuideList
        items={[
          "A Conductor workspace you add is a project of its own, not a worktree under the original in lpm's sidebar. Remove from lpm takes it out of lpm and leaves its folder, so Conductor keeps it.",
          "Your chats stay in Conductor. Notes an agent left in a workspace's .context folder stay in the folder, where an agent in lpm can read them.",
          "Copies and worktrees made in lpm show under the original, start with its services and actions, and share its session memory.",
        ]}
      />

      <GuideMore
        links={[
          { href: docsPath("copies-and-worktrees"), label: "copies and worktrees" },
          { href: docsPath("services"), label: "services" },
          { href: docsPath("layers"), label: "sharing a setup with your team" },
        ]}
      />
    </Section>
  );
}
