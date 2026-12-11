import Image from "next/image";
import Link from "next/link";
import { APP_NAME_QUALIFIER, PHONE_APP_LABEL } from "@/lib/app-facts";
import {
  AI_AGENTS_PATH,
  CHANGELOG_PATH,
  DOCS_PATH,
  FEATURES_PATH,
  MOBILE_PATH,
} from "@/lib/links";
import { GitHubStarButton } from "./github-star-button";
import { NavGet } from "./nav-get";
import { NavLink } from "./nav-link";
import { NavMobileMenu } from "./nav-mobile-menu";
import { ThemeToggle } from "./theme-toggle";

// No display utility here: callers own it. An unprefixed `inline-flex` baked in
// would tie with an unprefixed `hidden` on equal specificity and win on source
// order, silently disabling `hidden md:inline-flex` at phone widths.
const linkClass =
  "items-center h-9 px-1 text-[13px] transition-colors duration-200";

export function Nav() {
  return (
    <nav
      aria-label="Main navigation"
      className="fixed top-0 left-0 right-0 z-50 backdrop-blur-lg bg-white/80 dark:bg-[#111]/80 border-b border-gray-200/70 dark:border-gray-800/70"
    >
      <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 text-base font-bold tracking-tight text-gray-900 dark:text-white"
        >
          <Image
            src="/icon.png"
            alt=""
            width={20}
            height={20}
            className="h-5 w-5 rounded bg-gray-700 p-0.5"
          />
          lpm
          <span className="-ml-1 hidden font-normal text-gray-500 min-[412px]:inline dark:text-gray-400">
            {APP_NAME_QUALIFIER}
          </span>
        </Link>
        <div className="-mr-2 flex items-center gap-3 sm:gap-5">
          <span className="hidden sm:inline-flex">
            <GitHubStarButton />
          </span>
          <NavLink
            href={FEATURES_PATH}
            className={`hidden md:inline-flex ${linkClass}`}
          >
            Features
          </NavLink>
          <NavLink
            href={DOCS_PATH}
            className={`hidden min-[360px]:inline-flex ${linkClass}`}
          >
            Docs
          </NavLink>
          <NavLink
            href={AI_AGENTS_PATH}
            className={`hidden md:inline-flex whitespace-nowrap ${linkClass}`}
          >
            AI agents
          </NavLink>
          <NavLink
            href={MOBILE_PATH}
            className={`hidden lg:inline-flex whitespace-nowrap ${linkClass}`}
          >
            {PHONE_APP_LABEL}
          </NavLink>
          <NavLink href={CHANGELOG_PATH} className={`hidden md:inline-flex ${linkClass}`}>
            Changelog
          </NavLink>
          <NavGet />
          <ThemeToggle />
          <NavMobileMenu github={<GitHubStarButton />} />
        </div>
      </div>
    </nav>
  );
}
