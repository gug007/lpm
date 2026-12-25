import type { Metadata } from "next";
import Link from "next/link";
import { HeroDownload } from "@/components/home/hero-download";
import { NotFoundHelp } from "@/components/not-found/not-found-help";
import { PHONE_APP_LABEL } from "@/lib/app-facts";
import {
  AI_AGENTS_PATH,
  DOCS_PATH,
  DOWNLOAD_PATH,
  FEATURES_PATH,
  MOBILE_PATH,
} from "@/lib/links";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: true },
};

const LINKS = [
  { href: "/", label: "Home" },
  { href: DOWNLOAD_PATH, label: "Download lpm" },
  { href: FEATURES_PATH, label: "Everything lpm does" },
  { href: AI_AGENTS_PATH, label: "lpm for Claude Code & Codex" },
  { href: DOCS_PATH, label: "Docs and config reference" },
  { href: MOBILE_PATH, label: PHONE_APP_LABEL },
];

export default function NotFound() {
  return (
    <section className="pt-[clamp(6rem,14vh,9rem)] pb-20 text-center sm:pb-24">
      <div className="mx-auto max-w-2xl px-6">
        <p className="mb-5 text-xs font-medium uppercase tracking-[0.25em] text-gray-500 dark:text-gray-400">
          404
        </p>
        <h1 className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-600 bg-clip-text text-4xl font-extrabold leading-[1.1] tracking-tight text-transparent sm:text-5xl dark:from-white dark:via-gray-100 dark:to-gray-400">
          This page isn&apos;t here.
        </h1>
        <NotFoundHelp />
        <ul className="mx-auto mt-6 flex max-w-lg flex-wrap justify-center gap-2">
          {LINKS.map(({ href, label }) => (
            <li key={href}>
              <Link
                href={href}
                className="inline-flex min-h-11 items-center rounded-full border border-gray-200 px-4 text-sm font-medium text-gray-700 transition-colors hover:border-gray-400 hover:text-gray-900 dark:border-gray-800 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:text-white"
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-12 flex justify-center">
          <HeroDownload source="not-found" />
        </div>
      </div>
    </section>
  );
}
