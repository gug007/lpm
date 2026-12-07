"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { MOBILE_PATH } from "@/lib/links";

type Screen = { src: string; alt: string };

// Real lpm Link screens from Demo Mode. Apple Watch shows two Watch screens
// in place of the phone.
const FEATURES: {
  title: string;
  body: string;
  phone?: Screen;
  watch?: Screen[];
}[] = [
  {
    title: "Every project",
    body: "Which agent is working, done or waiting on you.",
    phone: {
      src: "/lpm-link/phone-projects.jpg",
      alt: "lpm Link listing projects, with a Claude question waiting in storefront",
    },
  },
  {
    title: "Answer an agent",
    body: "Allow, deny or reply from the push, or open the session.",
    phone: {
      src: "/lpm-link/phone-answer.jpg",
      alt: "Claude Code asking a question with three choices in lpm Link",
    },
  },
  {
    title: "Git review",
    body: "Read the diff, commit with an AI-written message, open a PR.",
    phone: {
      src: "/lpm-link/phone-diff.jpg",
      alt: "The Changes screen with a diff of CheckoutForm.tsx",
    },
  },
  {
    title: "Automations",
    body: "Run, pause or edit automations and read every run.",
    phone: {
      src: "/lpm-link/phone-automations.jpg",
      alt: "The Automations list with Release notes waiting for an answer",
    },
  },
  {
    title: "Usage limits",
    body: "Claude and Codex 5‑hour and weekly windows, and your pace.",
    phone: {
      src: "/lpm-link/phone-usage.jpg",
      alt: "The Usage screen with weekly and 5-hour meters",
    },
  },
  {
    title: "Apple Watch",
    body: "See which agent needs you and answer from your wrist.",
    watch: [
      {
        src: "/lpm-link/watch-needs-you.jpg",
        alt: "lpm on Apple Watch listing agents that need you",
      },
      {
        src: "/lpm-link/watch-permission.jpg",
        alt: "A permission prompt on Apple Watch with Deny and Allow",
      },
    ],
  },
];

export function DevicesCapabilities() {
  const [selected, setSelected] = useState(1);
  const screen = useRef<HTMLDivElement>(null);

  // Below lg the screen sits above the list, so bring it back into view.
  function pick(i: number, button: HTMLElement) {
    setSelected(i);
    const box = screen.current?.getBoundingClientRect();
    if (!box || box.top >= 0) return;
    if (box.bottom > button.getBoundingClientRect().top) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    screen.current?.scrollIntoView({
      behavior: still ? "auto" : "smooth",
      block: "start",
    });
  }

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 dark:text-gray-400">
            Also in the phone app
          </p>
          <h3 className="mt-2 text-balance text-xl font-bold tracking-tight sm:text-2xl">
            More than answering agents
          </h3>
        </div>
        <Link
          href={MOBILE_PATH}
          className="inline-flex min-h-11 items-center self-start text-sm font-medium text-gray-700 underline decoration-gray-300 underline-offset-4 transition-colors hover:text-gray-900 hover:decoration-current sm:self-auto dark:text-gray-300 dark:decoration-gray-600 dark:hover:text-white"
        >
          See the phone app
        </Link>
      </div>

      <div className="mt-6 grid gap-6 sm:mt-8 lg:grid-cols-[420px_minmax(0,1fr)] lg:gap-10">
        <ul className="grid gap-1.5 sm:grid-cols-2 lg:flex lg:flex-col">
          {FEATURES.map(({ title, body }, i) => {
            const on = i === selected;
            return (
              <li key={title}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-controls="phone-app-screen"
                  onClick={(e) => pick(i, e.currentTarget)}
                  className={`flex h-full min-h-[5.25rem] w-full cursor-pointer items-start gap-3.5 rounded-2xl px-[18px] py-4 text-left transition-colors ${
                    on
                      ? "bg-white shadow-[0_1px_2px_rgba(17,24,39,0.06),0_8px_24px_-12px_rgba(17,24,39,0.25)] ring-1 ring-gray-200 dark:bg-white/[0.06] dark:shadow-none dark:ring-white/10"
                      : "hover:bg-gray-50 dark:hover:bg-white/[0.03]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${
                      on
                        ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                        : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span>
                    <span className="block text-[15px] font-semibold text-gray-900 dark:text-gray-100">
                      {title}
                    </span>
                    <span className="mt-0.5 block text-[13.5px] leading-snug text-gray-600 dark:text-gray-400">
                      {body}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* Every screen stays mounted so switching never waits on a download. */}
        <div
          id="phone-app-screen"
          ref={screen}
          className="relative h-[30rem] scroll-mt-20 overflow-hidden rounded-[28px] bg-gray-100 max-lg:order-first sm:h-[37.75rem] dark:bg-[#1a1a1a]"
        >
          {FEATURES.map(({ title, phone, watch }, i) => {
            const on = i === selected;
            return (
              <div
                key={title}
                aria-hidden={!on}
                className={`absolute inset-0 flex items-center justify-center gap-4 transition-opacity duration-300 sm:gap-7 ${
                  on ? "opacity-100" : "pointer-events-none opacity-0"
                }`}
              >
                {phone && (
                  <div className="relative w-52 rounded-[2.4rem] bg-[#0b0b0c] p-1.5 shadow-[0_40px_70px_-36px_rgba(17,24,39,0.55),0_0_0_1px_rgba(0,0,0,0.12)] sm:w-64 sm:rounded-[46px]">
                    <Image
                      src={phone.src}
                      alt={phone.alt}
                      width={400}
                      height={870}
                      sizes="256px"
                      className="block h-auto w-full rounded-[2.05rem] sm:rounded-[40px]"
                    />
                    <span className="absolute left-1/2 top-3 h-[18px] w-[60px] -translate-x-1/2 rounded-full bg-black sm:top-[15px] sm:h-[21px] sm:w-[72px]" />
                  </div>
                )}
                {watch?.map(({ src, alt }) => (
                  <Image
                    key={src}
                    src={src}
                    alt={alt}
                    width={416}
                    height={496}
                    sizes="220px"
                    className="block w-[8.75rem] rounded-[19%/16%] shadow-[0_0_0_6px_#050506,0_0_0_7px_#3a3a40,0_30px_60px_-28px_rgba(0,0,0,0.6)] sm:w-[220px] sm:shadow-[0_0_0_7px_#050506,0_0_0_8px_#3a3a40,0_30px_60px_-28px_rgba(0,0,0,0.6)]"
                  />
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
