"use client";

import { useEffect, useSyncExternalStore } from "react";
import { DownloadLink } from "@/components/download-link";
import { HeroDownload } from "@/components/home/hero-download";
import { usePlatform } from "@/lib/use-platform";
import { browserLink, inviteNames, lpmLink, readInvite } from "./invite";
import { InviteCard } from "./invite-card";
import { ResendRequest } from "./resend-request";

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

// Chromium hands an unknown scheme to the OS quietly; Safari shows an error
// alert and Firefox an error page when lpm isn't installed, so there it waits
// for the button.
const opensQuietly = () => /Chrome\//.test(navigator.userAgent) && !/Firefox\//.test(navigator.userAgent);

const HEADING =
  "bg-gradient-to-br from-gray-900 via-gray-800 to-gray-600 bg-clip-text text-4xl font-extrabold leading-[1.1] tracking-tight text-transparent sm:text-5xl dark:from-white dark:via-gray-100 dark:to-gray-400";
const LEAD = "mx-auto mt-5 max-w-lg text-base leading-relaxed text-gray-600 dark:text-gray-400";
const SECONDARY =
  "inline-flex items-center justify-center rounded-full border border-gray-300 px-7 py-3.5 text-[17px] font-medium tracking-tight text-gray-900 transition-colors duration-200 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 dark:border-gray-700 dark:text-white dark:hover:bg-gray-900 dark:focus-visible:ring-white dark:focus-visible:ring-offset-gray-950";
const BUTTON =
  "inline-flex items-center justify-center rounded-full bg-gray-900 px-7 py-3.5 text-[17px] font-medium tracking-tight text-white shadow-sm transition-[background-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-[1px] hover:bg-gray-800 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 focus-visible:ring-offset-white active:translate-y-0 active:shadow-sm dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100 dark:focus-visible:ring-white dark:focus-visible:ring-offset-gray-950";

const WAY = "flex w-[220px] flex-col";
const NEEDS = "mt-2.5 text-[13px] leading-normal text-gray-500 dark:text-gray-400";

// In the words of "Two ways in" on the share terminal page.
const JOIN_NEEDS = {
  app: "Needs lpm, and the same network or Tailscale",
  browser: "Nothing to install, works from anywhere",
};

export function JoinSharedTab() {
  // null until the fragment has been read in the browser.
  const invite = useSyncExternalStore(subscribe, readInvite, () => null);
  const platform = usePlatform();
  const onPhone = platform === "ipad" || platform === "unsupported";
  const appLink = invite ? lpmLink(invite) : "";
  const webLink = invite ? browserLink(invite) : "";
  const names = invite ? inviteNames(invite) : null;

  useEffect(() => {
    if (platform === null) return;
    // Nothing to choose when the browser is the only way in.
    if (webLink && (onPhone || !appLink)) window.location.replace(webLink);
    else if (appLink && !onPhone && opensQuietly()) window.location.href = appLink;
  }, [appLink, webLink, onPhone, platform]);

  return (
    <section className="pt-[clamp(6rem,14vh,9rem)] pb-20 text-center sm:pb-24">
      <div className="mx-auto max-w-2xl px-6">
        <p className="mb-5 text-xs font-medium uppercase tracking-[0.25em] text-gray-500 dark:text-gray-400">
          Shared tab
        </p>
        {invite === "" ? (
          <>
            <h1 className={HEADING}>This link isn&apos;t complete.</h1>
            <p className={LEAD}>
              Part of the invite is missing, so it can&apos;t open. The person
              sharing the tab has the full link.
            </p>
            <ResendRequest />
            <p className="mt-10 text-sm text-gray-500 dark:text-gray-400">
              Want to share your own terminal?{" "}
              <DownloadLink className="font-medium text-gray-900 underline decoration-gray-300 underline-offset-4 transition-colors hover:decoration-current dark:text-gray-100 dark:decoration-gray-600">
                Get lpm
              </DownloadLink>
            </p>
          </>
        ) : (
          <>
            <h1 className={HEADING}>Join a shared tab</h1>
            <p className={LEAD}>
              {webLink
                ? "Someone shared a terminal tab with you in lpm. Open it in the lpm app, or join right here in your browser. They let you in from their computer."
                : "Someone shared a terminal tab with you in lpm. It opens in the lpm app on your computer, and they let you in from theirs."}
            </p>
            {names && <InviteCard {...names} />}
            {onPhone && !webLink ? (
              <p className="mx-auto mt-8 max-w-md rounded-xl border border-gray-200 px-5 py-4 text-sm text-gray-700 dark:border-gray-800 dark:text-gray-300">
                Open this link on the computer where you use lpm.
              </p>
            ) : (
              <div className="mt-8 flex flex-wrap justify-center gap-x-7 gap-y-6">
                {!onPhone && (
                  <div className={WAY}>
                    <a
                      href={appLink || undefined}
                      aria-disabled={!appLink}
                      aria-describedby="join-in-lpm"
                      className={BUTTON}
                    >
                      Open lpm
                    </a>
                    <p id="join-in-lpm" className={NEEDS}>
                      {JOIN_NEEDS.app}
                    </p>
                  </div>
                )}
                {webLink && (
                  <div className={WAY}>
                    {/* A button, not a link: analytics records outbound link
                        URLs, and this one carries the invite. */}
                    <button
                      type="button"
                      onClick={() => window.location.assign(webLink)}
                      aria-describedby="join-in-browser"
                      className={onPhone ? BUTTON : SECONDARY}
                    >
                      Join in browser
                    </button>
                    <p id="join-in-browser" className={NEEDS}>
                      {JOIN_NEEDS.browser}
                    </p>
                  </div>
                )}
              </div>
            )}
          </>
        )}
        {!onPhone && invite !== "" && (
          <div className="mt-16 border-t border-gray-200 pt-10 dark:border-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-400">
              {webLink
                ? "Don't have lpm? Join in your browser, or install it and open the link again."
                : "Don't have lpm yet? Install it, then open the link again."}
            </p>
            <div className="mt-6 flex justify-center">
              <HeroDownload source="join" />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
