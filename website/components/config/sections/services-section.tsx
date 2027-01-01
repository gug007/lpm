import { DocsHeading } from "@/components/docs/docs-heading";
import {
  SERVICES_DEPENDS_EXAMPLE,
  SERVICES_EXAMPLE,
  SERVICES_RESTART_EXAMPLE,
} from "../examples";
import { Callout } from "../callout";
import { DocLink } from "../doc-link";
import { FieldTable } from "../field-table";
import { Lede } from "../lede";
import { ConfigPlayground } from "../playground";
import { Section } from "../section";
import { serviceFields } from "../service-fields-data";
import { Strong } from "../strong";
import { docsPath } from "@/lib/docs-pages";

export function ServicesSection() {
  return (
    <Section
      title="Services"
      description={
        <>
          Services are the <Strong>long-running processes</Strong>{" "}that make up
          your project — your dev server, an API, a background worker, anything
          you&rsquo;d normally leave running in a terminal tab. lpm starts them
          together when you click Start and stops them when you click Stop.
          Most projects have at least one; a project with none still works as
          a home for terminals and agents — it just has no Start button.
        </>
      }
    >
      <Lede className="mb-3">
        If a command runs continuously, it&rsquo;s a service. If it finishes
        and exits — tests, a build, a migration — it belongs in{" "}
        <DocLink href={docsPath("actions")}>Actions</DocLink>{" "}instead. Each service can be
        written as a one-line shorthand (just the command) or as the full form
        when you need <code className="font-mono">cwd</code>,{" "}
        <code className="font-mono">port</code>, or{" "}
        <code className="font-mono">env</code>.
      </Lede>
      <ConfigPlayground
        filename="~/.lpm/projects/myapp.yml"
        initial={SERVICES_EXAMPLE}
      />
      <DocsHeading id="fields">Fields</DocsHeading>
      <FieldTable fields={serviceFields} />

      <Lede title="Services that depend on each other">
        When one service builds on another — a web app that talks to an API,
        an API that reads from the database — list the ones it needs in{" "}
        <code className="font-mono">dependsOn</code>. Start{" "}
        <code className="font-mono">web</code>{" "}here and lpm pulls in{" "}
        <code className="font-mono">api</code>{" "}and{" "}
        <code className="font-mono">db</code>{" "}for you and launches them in
        order: <code className="font-mono">db</code>, then{" "}
        <code className="font-mono">api</code>, then{" "}
        <code className="font-mono">web</code>. Give a service a{" "}
        <code className="font-mono">ready</code>{" "}check and the ones that
        need it wait until it passes, so{" "}
        <code className="font-mono">api</code>{" "}below doesn&rsquo;t start
        until the database accepts connections. Without a check, the next
        service starts right away.
      </Lede>
      <ConfigPlayground
        filename="~/.lpm/projects/myapp.yml"
        initial={SERVICES_DEPENDS_EXAMPLE}
      />

      <Lede title="Bringing a crashed service back">
        Add <code className="font-mono">restart: on-crash</code>{" "}and lpm
        starts the service again when its command fails, in the same tab. It
        waits a little longer before each try and stops after five, so a
        service that can&rsquo;t start doesn&rsquo;t loop all day. Crash alerts
        and automations wait until lpm has given up. lpm has to be open for it.
      </Lede>
      <ConfigPlayground
        filename="~/.lpm/projects/myapp.yml"
        initial={SERVICES_RESTART_EXAMPLE}
      />

      <Callout title="Starting and stopping">
        <p>
          Click <Strong>Start</Strong>{" "}in the project toolbar and lpm brings
          your services up together; click <Strong>Stop</Strong>{" "}and they all
          come down. To run just one, switch it on in the Start button&rsquo;s
          dropdown — lpm pulls in whatever it depends on. Selecting a project
          in the sidebar never starts it; a double-click can, if you turn on
          Double-click to start/stop in Settings.
        </p>
        <p>
          If you usually want a subset — say, the web app without the worker —
          define a <DocLink href={docsPath("profiles")}>profile</DocLink>{" "}and pick it from
          the same dropdown.
        </p>
      </Callout>
    </Section>
  );
}
