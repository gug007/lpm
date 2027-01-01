import { CliCommand } from "@/components/docs/cli-command";
import { DocLink } from "./doc-link";
import { fieldId, type Field } from "./field-table";
import { Strong } from "./strong";
import { docsPath } from "@/lib/docs-pages";

export const serviceFields: Field[] = [
  {
    name: "cmd",
    type: "string",
    required: true,
    description: (
      <>
        The shell command that starts the process — exactly what you&rsquo;d
        type into a terminal yourself, like{" "}
        <code className="font-mono">npm run dev</code>{" "}or{" "}
        <code className="font-mono">node server.js</code>. lpm runs it in the
        background, where it keeps running even after you quit the app, and
        streams its output into a read-only pane.
      </>
    ),
  },
  {
    name: "restart",
    type: "string",
    values: [
      { value: "on-crash" },
      { value: "never", isDefault: true },
    ],
    required: false,
    description: (
      <>
        <code className="font-mono">on-crash</code>{" "}starts the service again
        when its command ends with an error, after 2 seconds, then 4, 8, 16 and
        32 if it keeps crashing. After five tries lpm leaves it crashed; once
        it has stayed up for a minute, the count starts over. A service you
        stop, or one that finishes without an error, stays stopped. lpm does
        this while the app is open. Leave it out, or write{" "}
        <code className="font-mono">never</code>, and a crashed service stays
        down. In the app it&rsquo;s the service&rsquo;s{" "}
        <Strong>Start again if it crashes</Strong>{" "}switch.
      </>
    ),
  },
  {
    name: "ready",
    type: "string | int | map",
    required: false,
    description: (
      <>
        How lpm knows the service is up. Services that list it in{" "}
        <code className="font-mono">dependsOn</code>{" "}start once the check
        passes. Write <code className="font-mono">port</code>{" "}for the
        service&rsquo;s own port, another port number, a URL that should answer
        with a 2xx status, or{" "}
        <code className="font-mono">{'{ log: "ready in" }'}</code>{" "}for a
        line of its output. The map form takes one of{" "}
        <code className="font-mono">port</code>,{" "}
        <code className="font-mono">url</code>{" "}or{" "}
        <code className="font-mono">log</code>, plus{" "}
        <code className="font-mono">timeout</code>{" "}in seconds (30 if you
        leave it out). If the check hasn&rsquo;t passed by then, the tab says
        Not ready and the services waiting on it start anyway.
      </>
    ),
  },
  {
    name: "cmdMacos",
    type: "string",
    required: false,
    description: (
      <>
        What runs in place of <code className="font-mono">cmd</code>{" "}when
        lpm runs on macOS, for a project whose command differs between
        systems. A system without a command of its own runs{" "}
        <code className="font-mono">cmd</code>. The computer lpm runs on
        picks, so an SSH project&rsquo;s server command goes in{" "}
        <code className="font-mono">cmd</code>.
      </>
    ),
  },
  {
    name: "cmdLinux",
    type: "string",
    required: false,
    description: <>The same, for Linux.</>,
  },
  {
    name: "cmdWindows",
    type: "string",
    required: false,
    description: <>The same, for Windows.</>,
  },
  {
    name: "cwd",
    type: "string",
    required: false,
    description: (
      <>
        Start the service from a different folder than the project root — handy
        for monorepos where each app lives in its own subfolder like{" "}
        <code className="font-mono">./apps/web</code>. Relative paths resolve
        from <code className="font-mono">root</code>; absolute paths are used
        as-is. See <DocLink href={docsPath("path-resolution")}>Path resolution</DocLink>{" "}
        for <code className="font-mono">~</code>{" "}and SSH projects.
      </>
    ),
  },
  {
    name: "port",
    type: "int",
    required: false,
    description: (
      <>
        The port this service listens on. It&rsquo;s a label and a conflict
        check, not an assignment: lpm shows it next to the service in the Start
        menu, offers it under Open in lpm (Open in browser on Linux) until it
        sees the port the
        service actually opened, and checks that nothing else holds it when
        you press Start. lpm doesn&rsquo;t pass it to your command — put the
        port in <code className="font-mono">cmd</code>{" "}or{" "}
        <code className="font-mono">env</code>{" "}yourself — unless the
        original project sets{" "}
        <DocLink href={`${docsPath("project")}#${fieldId("copyPorts")}`}>
          <code className="font-mono">copyPorts</code>
        </DocLink>
        . Then the service starts with it as{" "}
        <code className="font-mono">$PORT</code>, moved up in each copy, so
        write <code className="font-mono">$PORT</code>{" "}where{" "}
        <code className="font-mono">cmd</code>{" "}would name the port.{" "}
        <Strong>Give each service its own port</Strong>{" "}—{" "}
        <CliCommand className="font-mono">lpm config validate</CliCommand>{" "}flags two
        services that share one.
      </>
    ),
  },
  {
    name: "portConflict",
    type: "string",
    values: [
      { value: "ask", isDefault: true },
      { value: "free" },
      { value: "fail" },
    ],
    required: false,
    description: (
      <>
        What to do when <code className="font-mono">port</code>{" "}is already
        taken at Start. <code className="font-mono">ask</code>{" "}(the default)
        asks before freeing it, <code className="font-mono">free</code>{" "}frees
        it without asking, and <code className="font-mono">fail</code>{" "}refuses
        to start. Freeing stops the other lpm project holding the port, or ends
        the process that holds it.
      </>
    ),
  },
  {
    name: "env",
    type: "map",
    required: false,
    description: (
      <>
        Extra environment variables to set just for this service — things like{" "}
        <code className="font-mono">API_URL</code>{" "}or{" "}
        <code className="font-mono">NODE_ENV</code>. Useful when you don&rsquo;t
        want to commit them to a <code className="font-mono">.env</code>{" "}file.
      </>
    ),
  },
  {
    name: "dependsOn",
    type: "[]string",
    required: false,
    description: (
      <>
        Other services this one needs — name them here and lpm starts them
        first, pulling them in automatically whenever you start this service
        (even if you only picked this one). This service starts once each of
        them is ready; one without a{" "}
        <code className="font-mono">ready</code>{" "}check counts as ready as
        soon as it has started. Also accepted as <code className="font-mono">depends_on</code>.
      </>
    ),
  },
];
