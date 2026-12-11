import Link from "next/link";
import { LINK } from "@/components/prose";
import { SectionHeader } from "@/components/section-header";
import { docsPath } from "@/lib/docs-pages";
import { InstallTabs } from "./install-tabs";

export function Install() {
  return (
    <section
      id="install"
      className="scroll-mt-20 border-y border-gray-200 bg-gray-50/60 py-16 sm:py-20 dark:border-gray-800/60 dark:bg-white/[0.015]"
    >
      <div className="mx-auto max-w-3xl px-6">
        <SectionHeader
          title="Install it"
          description="No account needed. Install it, then open your first project."
          className="mb-8"
        />
        <InstallTabs />
        <p className="mt-6 text-center text-sm text-gray-500 dark:text-gray-400">
          Something in the way? The{" "}
          <Link href={docsPath("install")} className={LINK}>
            install guide
          </Link>{" "}
          has the fixes, from SmartScreen to the wrong Mac build.
        </p>
      </div>
    </section>
  );
}
