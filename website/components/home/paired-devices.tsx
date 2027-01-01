"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { DevicesCapabilities } from "@/components/home/devices-capabilities";
import { AskTrail } from "@/components/home/paired-devices-ask-trail";
import { DevicesStores } from "@/components/home/paired-devices-stores";
import { SectionHeader } from "@/components/section-header";
import { detectedOs, usePlatform } from "@/lib/use-platform";

// Only the phone app page plays the handoff, so the home page doesn't download it.
const PhoneScene = dynamic(() =>
  import("@/components/home/devices-phone-scene").then((m) => m.PhoneScene),
);

type Props = {
  // false on the phone app page itself, which keeps only the mirror, drops
  // everything that would point back at that page, and tells the handoff in
  // its own words so the two pages don't share a block of copy.
  companionLink?: boolean;
  flush?: boolean;
};

const COPY = {
  home: {
    eyebrow: "Across devices",
    title: "The same terminal, on your Mac and in your pocket",
    description:
      "When Claude Code, Codex or Gemini CLI needs you, your phone gets a notification. Allow, deny or reply right from it, or open the terminal there — one session, running on your Mac the whole time.",
    summary:
      "One Claude Code question followed across three screens. On the Mac, lpm shows auth-service, where Claude has tightened the login rate limiter and asks how to ship it: commit and open a PR, commit only, or type something else. On the locked iPhone the question arrives as a notification with a button for each answer. On an Apple Watch the same notification shows the same buttons.",
  },
  // The home copy for Windows and Linux visitors.
  homePc: {
    title: "The same terminal, on your computer and in your pocket",
    description:
      "When Claude Code, Codex or Gemini CLI needs you, your phone gets a notification. Allow, deny or reply right from it, or open the terminal there — one session, running on your computer the whole time.",
  },
  mobile: {
    eyebrow: "Desktop + phone",
    title: "Watch one session change hands",
    description:
      "A Claude Code turn stops for approval on the Mac, the push lands on your phone, and you answer there. The Mac then takes the terminal back; the session itself never leaves the Mac.",
    summary:
      "An animation of one Claude Code session handed between a Mac and an iPhone. The agent pauses before it commits, and a push with its question reaches the locked phone and the Apple Watch beside it, with Reply, Review Changes and Open Tab under it. Open Tab moves the terminal to the phone, so the Mac tab reads “Active in iPhone” and offers Take control. The reply goes in from the phone, the agent keeps working, and then the Mac takes the terminal back.",
  },
};

export function PairedDevices({ companionLink = true, flush = false }: Props) {
  const [paused, setPaused] = useState(false);

  const os = detectedOs(usePlatform());
  const onPc = os === "windows" || os === "linux";

  const copy = companionLink ? COPY.home : COPY.mobile;
  const heading = companionLink && onPc ? COPY.homePc : copy;

  return (
    <section
      id="phone-and-watch"
      data-pd-paused={paused || undefined}
      className={`${flush ? "pb-16 sm:pb-20" : "py-12 sm:py-14"} overflow-x-clip`}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeader
          className="mb-12"
          eyebrow={
            <span className="inline-flex items-center gap-1.5">
              <span
                className="relative inline-flex h-1.5 w-1.5"
                aria-hidden="true"
              >
                <span className="absolute inline-flex h-full w-full motion-safe:animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </span>
              {copy.eyebrow}
            </span>
          }
          title={heading.title}
          description={heading.description}
        />

        {companionLink ? (
          <>
            <p className="sr-only">{copy.summary}</p>
            <AskTrail computer={onPc ? "computer" : "Mac"} />
            <DevicesStores />
            <div className="mt-10 border-t border-gray-200 pt-8 sm:mt-12 dark:border-gray-800/60">
              <DevicesCapabilities />
            </div>
          </>
        ) : (
          <PhoneScene
            paused={paused}
            onTogglePause={() => setPaused((p) => !p)}
            summary={copy.summary}
          />
        )}
      </div>
    </section>
  );
}
