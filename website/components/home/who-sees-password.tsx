import Link from "next/link";
import { SectionHeader } from "@/components/section-header";
import { WEBSITE_LOGIN_PATH } from "@/lib/links";
import { WhoSeesPasswordBoard } from "./who-sees-password-board";

export function WhoSeesPassword() {
  return (
    <section className="py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeader
          eyebrow="Who sees your password?"
          title="lpm signs your AI agent in. The agent’s eyes stay shut."
          description="lpm types your saved login into the website itself. Switch to see where a password goes when you paste it into the chat instead."
          className="mb-8 sm:mb-10"
        />
        <WhoSeesPasswordBoard />
        <p className="mt-6 text-center text-sm">
          <Link
            href={WEBSITE_LOGIN_PATH}
            className="inline-flex min-h-11 items-center font-medium text-gray-700 underline decoration-gray-300 underline-offset-4 transition-colors hover:text-gray-900 hover:decoration-current dark:text-gray-300 dark:decoration-gray-600 dark:hover:text-white"
          >
            How agents sign in to websites
          </Link>
        </p>
      </div>
    </section>
  );
}
