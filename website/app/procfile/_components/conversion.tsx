import Link from "next/link";
import type { ReactNode } from "react";
import { CodeBlock } from "@/components/config/code-block";
import { CODE, LINK } from "@/components/prose";
import { SectionHeader } from "@/components/section-header";
import { docsPath } from "@/lib/docs-pages";

const PROCFILE = `# Procfile.dev
web: bin/rails server -p 3000
css: bin/rails tailwindcss:watch
worker: bundle exec sidekiq`;

const SERVICES = `services:
  web:
    cmd: bin/rails server -p 3000
    port: 3000
  css: bin/rails tailwindcss:watch
  worker: bundle exec sidekiq`;

const RULES: { key: string; term: ReactNode; body: ReactNode }[] = [
  {
    key: "which",
    term: "Which file it reads",
    body: (
      <>
        <code className={CODE}>Procfile.dev</code>, or{" "}
        <code className={CODE}>Procfile</code>{" "}when there is no{" "}
        <code className={CODE}>.dev</code>{" "}one. It looks in folders such as{" "}
        <code className={CODE}>backend/</code>{" "}and{" "}
        <code className={CODE}>apps/*</code>{" "}too. It skips comments and the{" "}
        <code className={CODE}>release</code>{" "}line.
      </>
    ),
  },
  {
    key: "once",
    term: "When it reads it",
    body: "Once, as you add the folder. After that the list is lpm's own, so a line you add to the Procfile later has to be added in lpm too.",
  },
  {
    key: "untouched",
    term: "What happens to the file",
    body: (
      <>
        Nothing. Heroku, <code className={CODE}>bin/dev</code>{" "}and{" "}
        <code className={CODE}>foreman export</code>{" "}keep working, and
        teammates can stay on the tool they have.
      </>
    ),
  },
  {
    key: "port",
    term: (
      <>
        A line that uses <code className={CODE}>$PORT</code>
      </>
    ),
    body: (
      <>
        Foreman and Overmind hand every process a port. lpm doesn&apos;t by
        default: write the number in the command, as Rails&apos; own{" "}
        <code className={CODE}>Procfile.dev</code>{" "}does, or give the service{" "}
        <code className={CODE}>{'env: { PORT: "3000" }'}</code>. With copies of
        a project on{" "}
        <Link href={`${docsPath("copies-and-worktrees")}#good-to-know`} className={LINK}>
          their own ports
        </Link>
        , lpm sets <code className={CODE}>PORT</code>{" "}for you.
      </>
    ),
  },
  {
    key: "env",
    term: (
      <>
        Your <code className={CODE}>.env</code>
      </>
    ),
    body: (
      <>
        Foreman and Overmind load it into every process. lpm leaves that to
        your app, as dotenv, Next.js and Vite already do. For anything that
        reads the shell instead, put the variables in the service&apos;s{" "}
        <code className={CODE}>env:</code>.
      </>
    ),
  },
  {
    key: "order",
    term: "Start order and subsets",
    body: (
      <>
        A Procfile has no place for either.{" "}
        <code className={CODE}>dependsOn: [redis]</code>{" "}starts Redis before
        the worker, and a{" "}
        <Link href={docsPath("profiles")} className={LINK}>
          profile
        </Link>{" "}
        saves a subset by name, such as web without the worker.
      </>
    ),
  },
];

export default function Conversion() {
  return (
    <section id="conversion" className="scroll-mt-20 py-16 sm:py-20">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          title="What lpm makes of your Procfile"
          description="Same names, same commands. You don't write the file on the right; lpm does when you add the folder."
          className="mb-10"
        />
        <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
          <CodeBlock filename="Procfile.dev">{PROCFILE}</CodeBlock>
          <CodeBlock filename="~/.lpm/projects/bookshelf.yml">
            {SERVICES}
          </CodeBlock>
        </div>
        <dl className="mt-8 grid gap-x-10 gap-y-7 md:grid-cols-2">
          {RULES.map(({ key, term, body }) => (
            <div key={key}>
              <dt className="font-semibold leading-snug text-gray-900 dark:text-gray-100">
                {term}
              </dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {body}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
