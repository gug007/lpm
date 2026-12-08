import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { SectionHeader } from "@/components/section-header";
import { WATCH_PATH } from "@/lib/links";

// Real Watch screens from the simulator, against lpm Link's sample projects.
const SCREENS: { src: string; title: string; body: string; alt: string }[] = [
  {
    src: "/lpm-link/watch-needs-you.jpg",
    title: "Who needs you",
    body: "Permission prompts and questions come first, finished turns after, each with its project, agent and question.",
    alt: "lpm on Apple Watch listing a Claude permission prompt in billing-api and a Claude question in checkout-web",
  },
  {
    src: "/lpm-link/watch-permission.jpg",
    title: "Answer in a tap",
    body: "See the command, then Deny or Allow. Tap one of an agent's choices, tell Claude what to do instead, or reply by voice.",
    alt: "A Claude Code permission prompt on Apple Watch with its command, Deny and Allow buttons, and Tell Claude",
  },
  {
    src: "/lpm-link/watch-talk.jpg",
    title: "Talk",
    body: "Say what you want, like “restart storefront”, check the plan, and approve it. If it needs a project, pick one on the Watch.",
    alt: "Talk on Apple Watch asking Run this plan? with one step, Restart storefront, and Approve and Say it differently buttons",
  },
  {
    src: "/lpm-link/watch-face.jpg",
    title: "On your watch face",
    body: "Complications show how many agents need you, and the Smart Stack widget adds the first question.",
    alt: "An Apple Watch face with two lpm complications, each showing that 3 agents need you",
  },
];

export default function OnYourWatch() {
  return (
    <section id="watch" className="scroll-mt-20 py-20 sm:py-24">
      <div className="max-w-5xl mx-auto px-6">
        <SectionHeader
          eyebrow="On your Apple Watch"
          title="Answer your agents from your wrist"
          description="lpm Link's Apple Watch app lists every agent and automation waiting on you, and sends your answer without taking out your phone."
          className="mb-12"
        />
        <ul className="grid grid-cols-2 gap-x-6 gap-y-10 rounded-3xl bg-[radial-gradient(120%_90%_at_50%_0%,#1f2937_0%,#111113_65%)] px-5 py-8 sm:px-10 sm:py-10 lg:grid-cols-4">
          {SCREENS.map(({ src, title, body, alt }) => (
            <li key={src} className="flex flex-col items-center text-center">
              <Image
                src={src}
                alt={alt}
                width={416}
                height={496}
                sizes="176px"
                className="w-full max-w-[176px] rounded-[19%/16%] shadow-[0_0_0_5px_#050506,0_0_0_6px_#2c2c31]"
              />
              <h3 className="mt-5 text-sm font-semibold text-white">{title}</h3>
              <p className="mt-1.5 text-pretty text-[13px] leading-snug text-gray-400">
                {body}
              </p>
            </li>
          ))}
        </ul>
        <p className="mx-auto mt-6 max-w-xl text-pretty text-center text-sm leading-relaxed text-gray-500 dark:text-gray-400">
          Works with lpm Link on your iPhone nearby, on watchOS 10 or later.
          Answers need your Watch unlocked on your wrist.
        </p>
        <div className="mt-4 text-center">
          <Link
            href={WATCH_PATH}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-gray-700 transition-colors hover:text-gray-950 dark:text-gray-300 dark:hover:text-white"
          >
            Everything lpm does on Apple Watch
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
