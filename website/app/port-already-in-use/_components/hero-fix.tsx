"use client";

import { ArrowDown } from "lucide-react";
import { useDetectedOs } from "@/app/claude-code-statusline-generator/_components/output-os";
import { FIX_ID, FIX_WAYS } from "./fix-data";
import FixSteps from "./fix-steps";

export default function HeroFix() {
  const os = useDetectedOs();
  const {
    name,
    steps: [see, stop],
  } = FIX_WAYS.find(({ systems }) => systems.includes(os))!;
  return (
    <div className="mx-auto mt-6 max-w-2xl rounded-2xl border border-gray-200 bg-white p-4 text-left sm:mt-8 sm:p-5 dark:border-gray-800 dark:bg-white/[0.02]">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 sm:mb-3">
        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">{name}</h2>
        <a
          href={`#${FIX_ID}`}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md text-[13px] font-medium text-gray-600 transition-colors hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 dark:text-gray-400 dark:hover:text-white dark:focus-visible:ring-white"
        >
          {os === "windows" ? "macOS, Linux and other ways" : "Windows and other ways"}
          <ArrowDown className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>
      <FixSteps
        className="space-y-3.5"
        steps={[
          { label: "See what holds it", command: see.command },
          { label: "Stop it", command: stop.command },
        ]}
      />
    </div>
  );
}
