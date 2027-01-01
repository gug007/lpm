import { CliCommand } from "@/components/docs/cli-command";
import { docsPath } from "@/lib/docs-path";
import {
  AUTOMATIONS_PATH,
  CLAUDE_ACCOUNTS_PATH,
  SSH_TERMINAL_MAC_PATH,
} from "@/lib/links";
import { DocLink } from "./doc-link";
import type { Field } from "./field-table";

export const projectFields: Field[] = [
  {
    name: "name",
    type: "string",
    required: false,
    description: (
      <>
        The project&rsquo;s name — what the sidebar shows unless you set a{" "}
        <code className="font-mono">label</code>, and what the{" "}
        <code className="font-mono">lpm</code>{" "}CLI calls it. Defaults to the
        config file&rsquo;s name, so <code className="font-mono">myapp.yml</code>{" "}
        is the project <code className="font-mono">myapp</code>. Changing it in
        the app&rsquo;s config editor renames the file.
      </>
    ),
  },
  {
    name: "root",
    type: "string",
    required: true,
    description: (
      <>
        The folder on your computer where this project lives. Every relative
        path in the config (like <code className="font-mono">cwd</code>) is
        resolved from here. <code className="font-mono">~</code>{" "}is a shortcut
        for your home directory (e.g.{" "}
        <code className="font-mono">~/Projects/myapp</code>). Required for
        local projects; an SSH project has an{" "}
        <code className="font-mono">ssh</code>{" "}block instead.
      </>
    ),
  },
  {
    name: "label",
    type: "string",
    required: false,
    description: (
      <>
        The name the app shows for the project, when you want something
        friendlier than <code className="font-mono">name</code>. Renaming a
        project in the app changes this, not the file name.
      </>
    ),
  },
  {
    name: "about",
    type: "string",
    required: false,
    description: (
      <>
        A few lines on what the project is for, in Markdown, with the links to
        its ticket or thread. Each link shows as its site&rsquo;s icon beside
        the project&rsquo;s name in the sidebar. A duplicate or worktree has
        its own. The app writes this field when you right-click the project
        and choose About&hellip;, and so does{" "}
        <CliCommand className="font-mono">lpm about</CliCommand>. See{" "}
        <DocLink href={`${docsPath("copies-and-worktrees")}#about`}>
          what each copy is for
        </DocLink>
        .
      </>
    ),
  },
  {
    name: "ssh",
    type: "map",
    required: false,
    description: (
      <>
        Makes this an SSH project: services, actions, and terminals run on a
        remote machine instead of this computer.{" "}
        <code className="font-mono">host</code>{" "}and{" "}
        <code className="font-mono">user</code>{" "}are required;{" "}
        <code className="font-mono">port</code>{" "}defaults to 22;{" "}
        <code className="font-mono">key</code>{" "}points to an identity file
        (leave it out to use ssh-agent or your{" "}
        <code className="font-mono">~/.ssh/config</code>);{" "}
        <code className="font-mono">dir</code>{" "}is the remote working folder.
        More in{" "}
        <DocLink href={SSH_TERMINAL_MAC_PATH}>SSH projects on a Mac</DocLink>.
      </>
    ),
  },
  {
    name: "claudeAccount",
    type: "string",
    required: false,
    description: (
      <>
        Id of the Claude account this project&rsquo;s terminals, actions, and
        AI features always use. Accounts are managed in the desktop app under
        Settings &rarr; Accounts &amp; usage, which also writes this field for
        you via the project menu. Set it to an empty string to always use your
        main Claude login; leave it out to use your main accounts. Not applied
        to SSH projects — the remote host has its own Claude login. See{" "}
        <DocLink href={CLAUDE_ACCOUNTS_PATH}>
          multiple Claude Code accounts
        </DocLink>
        .
      </>
    ),
  },
  {
    name: "claudeAccounts",
    type: "[]string",
    required: false,
    description: (
      <>
        Up to three Claude account ids, in order, for this project&rsquo;s new
        sessions to take turns on when account switching is turned on in
        Settings. Each new session starts on the first listed account that is
        under 90% of its 5-hour and weekly limits; sessions already running
        stay where they are. Use{" "}
        <code className="font-mono">default</code>{" "}for the main login.
        Ignored when{" "}
        <code className="font-mono">claudeAccount</code>{" "}is set.
      </>
    ),
  },
  {
    name: "codexAccount",
    type: "string",
    required: false,
    description: (
      <>
        Id of the Codex account this project&rsquo;s new Codex sessions use.
        Accounts are added in the desktop app under Settings &rarr; Accounts
        &amp; usage, and the project menu writes this field for you. Set it to
        an empty string to always use your main Codex login; leave it out to
        follow the parent project, then your main login. A resumed conversation
        goes back to the account it began on. Not applied to SSH projects.
      </>
    ),
  },
  {
    name: "autoPull",
    type: "bool",
    required: false,
    description: (
      <>
        Whether lpm fast-forwards this project by itself when origin has new
        commits. It only pulls when the branch has no uncommitted changes and
        no commits of yours to push, and waits while an agent is working. The
        desktop app writes this field from the project&rsquo;s Git menu &rarr;
        Auto pull. Leave it out to follow the parent project (for a duplicate
        or worktree), then Settings &rarr; Git &rarr; Auto pull.
      </>
    ),
  },
  {
    name: "worktreeFiles",
    type: "map",
    required: false,
    description: (
      <>
        The git-ignored files, such as <code className="font-mono">.env</code>
        , that a new worktree of this project brings along.{" "}
        <code className="font-mono">copy</code>{" "}lists the ones each worktree
        gets its own copy of, and <code className="font-mono">link</code>{" "}the
        ones it links to, so an edit in the project reaches every worktree.
        The New worktree dialog&rsquo;s Options write it. Leave it out to copy
        the ignored files that look like local configuration;{" "}
        <code className="font-mono">{"{}"}</code>{" "}brings none.
      </>
    ),
  },
  {
    name: "terminal",
    type: "map",
    required: false,
    description: (
      <>
        Its <code className="font-mono">shell</code>{" "}is what this
        project&rsquo;s plain terminals open in, by name or path:{" "}
        <code className="font-mono">fish</code>,{" "}
        <code className="font-mono">/opt/homebrew/bin/fish</code>, or on
        Windows <code className="font-mono">pwsh</code>{" "}or{" "}
        <code className="font-mono">wsl</code>. It overrides Settings &rarr;
        Terminal &rarr; Shell. Services, actions and agent tabs keep your login
        shell.
      </>
    ),
  },
  {
    name: "jobs",
    type: "map",
    required: false,
    description: (
      <>
        The project&rsquo;s automations, by id: what each one runs and when.
        The Automations view writes these, so you rarely edit them by hand. See{" "}
        <DocLink href={AUTOMATIONS_PATH}>scheduled agent runs</DocLink>.
      </>
    ),
  },
  {
    name: "copyPorts",
    type: "bool | int",
    required: false,
    description: (
      <>
        Gives each duplicate and worktree of this project its own ports, so
        they can run side by side. <code className="font-mono">true</code>{" "}
        moves every service&rsquo;s <code className="font-mono">port</code>{" "}
        up 100 per copy: copy 1 runs <code className="font-mono">web</code>{" "}
        on 3100 where the original uses 3000, copy 2 on 3200. A number such as{" "}
        <code className="font-mono">10</code>{" "}sets the step instead. Each
        service then starts with <code className="font-mono">PORT</code>{" "}
        (its own port), <code className="font-mono">LPM_PORT_&lt;SERVICE&gt;</code>{" "}
        for every service with a port, and{" "}
        <code className="font-mono">LPM_PORT_OFFSET</code>, in the original
        too, so write <code className="font-mono">$PORT</code>{" "}in a command
        that would name its port. In a copy, an{" "}
        <code className="font-mono">env</code>{" "}value or{" "}
        <code className="font-mono">ready</code>{" "}check naming one of the
        original&rsquo;s local ports points at the copy&rsquo;s. Set it on the
        original only; Give each copy its own ports in the Duplicate and New
        worktree dialogs writes it. Leave it out and copies use the
        original&rsquo;s ports. Containers, databases and browser cookies
        stay shared.
      </>
    ),
  },
  {
    name: "copySetup",
    type: "string",
    required: false,
    description: (
      <>
        A command that runs in each new duplicate and worktree once it&rsquo;s
        made, before anything starts in it, such as{" "}
        <code className="font-mono">npm run db:create</code>.{" "}
        <code className="font-mono">LPM_PROJECT_NAME</code>{" "}is the
        copy&rsquo;s name and <code className="font-mono">LPM_ORIGINAL_ROOT</code>{" "}
        the original&rsquo;s folder. It can live in the repo&rsquo;s{" "}
        <code className="font-mono">.lpm.yml</code>, where lpm asks before
        running it; <code className="font-mono">&quot;&quot;</code>{" "}here turns
        that one off. The Duplicate and New worktree dialogs set it under
        Advanced.
      </>
    ),
  },
  {
    name: "copyCleanup",
    type: "string",
    required: false,
    description: (
      <>
        A command that runs in a duplicate or worktree just before it&rsquo;s
        deleted, with the same variables as{" "}
        <code className="font-mono">copySetup</code>. If it fails, the copy is
        deleted anyway and lpm shows what it printed.
      </>
    ),
  },
  {
    name: "copySlot",
    type: "int",
    required: false,
    description: (
      <>
        Written by lpm in each copy&rsquo;s file: which of the original&rsquo;s
        copies it is, for its ports. lpm numbers a copy when it&rsquo;s made
        and reuses the lowest free number, so a copy&rsquo;s ports don&rsquo;t
        change while it exists. Don&rsquo;t write or change it yourself.
      </>
    ),
  },
];
