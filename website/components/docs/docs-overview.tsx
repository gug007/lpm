import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ConfigPaths } from "@/components/config/ai/config-paths";
import { ConfigIntro } from "@/components/config/config-intro";
import { LatestRelease } from "@/components/latest-release";
import { LINK } from "@/components/prose";
import { DOCS_GROUPS, docsPath } from "@/lib/docs-pages";
import { DocsTitle } from "./docs-title";

// The docs overview's own words, shared by /docs and its Markdown at /docs.md.
export function DocsOverview() {
  return (
    <>
      <DocsTitle>lpm docs</DocsTitle>
      <p className="mt-4 text-[15px] leading-relaxed text-gray-600 dark:text-gray-400">
        lpm is a free desktop app for macOS, Windows and Linux that starts
        your projects&apos; dev servers and runs AI coding agents beside them.
        These docs cover how to use the app and how to configure a project.
      </p>
      <LatestRelease source="docs-latest" className="mt-6" />
      <p className="mt-6 mb-8 text-[15px] leading-relaxed text-gray-600 dark:text-gray-400">
        New here? The{" "}
        <Link href={docsPath("quickstart")} className={LINK}>
          five-minute quickstart
        </Link>{" "}
        takes you from the download to two agents in one project, then see{" "}
        <Link href={docsPath("concepts")} className={LINK}>
          how lpm is organized
        </Link>
        . To set a project up, ask your AI agent, or edit the config
        yourself: every key is in the reference.
      </p>

      <ConfigPaths />

      <ConfigIntro />

      <h2 className="mt-14 text-xl font-bold tracking-tight text-gray-900 dark:text-white">
        Every page
      </h2>
      <div className="mt-5 grid gap-x-8 gap-y-8 sm:grid-cols-2">
        {DOCS_GROUPS.map((group) => (
          <section key={group.title}>
            <h3 className="text-[12px] font-semibold uppercase tracking-widest text-gray-500 dark:text-gray-400">
              {group.title}
            </h3>
            <ul className="mt-3 space-y-3">
              {group.pages.map((page) => (
                <li key={page.slug}>
                  <Link href={docsPath(page.slug)} className="group block">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-gray-100">
                      {page.title}
                      <ArrowRight
                        className="h-3.5 w-3.5 text-gray-400 transition-transform group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </span>
                    <span className="mt-0.5 block text-[13px] leading-relaxed text-gray-500 dark:text-gray-400">
                      {page.description}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
