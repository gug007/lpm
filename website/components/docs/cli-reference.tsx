import { CommandBlock } from "@/components/command-block";
import { DocLink } from "@/components/config/doc-link";
import { Section } from "@/components/config/section";
import { CODE, LINK, P } from "@/components/prose";
import cli from "@/lib/cli-reference.json";
import { docsPath } from "@/lib/docs-pages";
import { cliCommandId } from "./cli-command";
import { DocsHeading } from "./docs-heading";
import { GuideList } from "./guide-list";
import { ReferenceRows } from "./reference-rows";

// Written by scripts/import-cli-help.mjs from the CLI's own help, so this page
// says what `lpm <command> -h` says.
export function CliReference() {
  return (
    <Section
      title="lpm CLI"
      description={`All ${cli.commands.length} commands of the lpm command line in lpm ${cli.version}, in the words of its own help.`}
    >
      <p className={P}>
        Settings puts <code className={CODE}>lpm</code> on your PATH, and the
        lpm skills teach Claude Code, Codex and other agents to use it:{" "}
        <DocLink href={docsPath("ask-your-agent")}>Ask your agent</DocLink>{" "}
        has both.
      </p>
      <div className="mt-4">
        <GuideList
          items={[
            "In an lpm terminal or a project folder you can leave out the project name: lpm works it out from where you are.",
            <>
              Add <code className={CODE}>--json</code> to almost any command
              for one JSON object an agent can read.
            </>,
            "Exit codes: 0 when it worked, 2 for a usage error, a name it can't find or the app not running, and 1 for an error or a timeout.",
            <>
              <code className={CODE}>lpm help &lt;command&gt;</code> prints the
              same help in a terminal.
            </>,
          ]}
        />
      </div>

      <DocsHeading id="commands">Commands</DocsHeading>
      <ReferenceRows
        rows={cli.commands.map(({ name, about }) => ({
          key: name,
          term: (
            <a href={`#${cliCommandId(name)}`} className={LINK}>
              lpm {name}
            </a>
          ),
          about,
        }))}
      />

      {cli.commands.map(({ name, about, usage, subcommands, options }) => (
        <section key={name}>
          <DocsHeading id={cliCommandId(name)} level={3}>
            <code className="font-mono">lpm {name}</code>
          </DocsHeading>
          <p className={P}>{about}</p>
          <CommandBlock size="sm" className="mt-3">
            {usage}
          </CommandBlock>
          {subcommands.length > 0 && (
            <div className="mt-3">
              <ReferenceRows
                rows={subcommands.map((sub) => ({
                  key: sub.name,
                  term: `lpm ${name} ${sub.name}`,
                  about: sub.about,
                }))}
              />
            </div>
          )}
          {options.length > 0 && (
            <div className="mt-3">
              <ReferenceRows
                rows={options.map(({ flags, about: optionAbout }) => ({
                  key: flags,
                  term: flags,
                  about: optionAbout,
                }))}
              />
            </div>
          )}
        </section>
      ))}
    </Section>
  );
}
