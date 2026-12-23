import { COMPARE_LABELS, FOOTER_GROUPS } from "@/lib/footer-links";
import {
  REPO_URL,
  SPONSORS_ENABLED,
  TELEGRAM_URL,
  VS_BASE_PATH,
  VS_SLUGS,
  vsPath,
} from "@/lib/links";
import { FooterFollow } from "./footer-follow";
import { FooterGroup } from "./footer-group";
import { FooterRelease } from "./footer-release";
import { FooterSponsor } from "./footer-sponsor";
import { TelegramIcon } from "./telegram-icon";

const headingClass =
  "text-sm font-semibold text-gray-900 dark:text-white";
const linkClass =
  "inline-flex items-center py-1 text-[13px] leading-snug text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors duration-200";

const COMPARE_LINKS = [
  ...VS_SLUGS.map((slug) => ({
    href: vsPath(slug),
    label: `lpm vs ${COMPARE_LABELS[slug]}`,
  })),
  { href: VS_BASE_PATH, label: "All comparisons" },
];

export function Footer() {
  return (
    <footer className="border-t border-gray-200 dark:border-gray-800 py-14">
      <div data-nosnippet className="max-w-6xl mx-auto px-6">
        <FooterRelease />
        <div className="grid sm:grid-cols-2 sm:gap-x-5 sm:gap-y-10 md:grid-cols-3 lg:grid-cols-5">
          {FOOTER_GROUPS.map(({ heading, links, withComparisons }) => (
            <FooterGroup
              key={heading}
              heading={heading}
              links={withComparisons ? [...COMPARE_LINKS, ...links] : links}
              headingClassName={headingClass}
              linkClassName={linkClass}
              listClassName="space-y-0.5 sm:mt-3"
            />
          ))}
        </div>

        {SPONSORS_ENABLED && <FooterSponsor />}

        <FooterFollow />

        <div className="mt-8 flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 ${linkClass}`}
            >
              <TelegramIcon className="w-3.5 h-3.5" />
              Ask questions on Telegram
            </a>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={linkClass}
            >
              Source on GitHub
            </a>
          </div>
          <p className="text-[13px] text-gray-500 dark:text-gray-400">
            Free and open source, built for developers.
          </p>
        </div>
      </div>
    </footer>
  );
}
