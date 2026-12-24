import { STACK_SUMMARIES } from "./stack-summary";
import { StacksBrowser } from "./stacks-browser";

const NOTE_LINK = "underline underline-offset-2 hover:text-gray-900 dark:hover:text-white";

export function StacksGrid() {
  return (
    <section id="stacks" className="scroll-mt-4 pb-16 sm:pb-20">
      <div className="mx-auto max-w-5xl px-6">
        <StacksBrowser groups={STACK_SUMMARIES} />
        <p className="mt-10 max-w-2xl text-pretty text-xs leading-relaxed text-gray-500 dark:text-gray-400">
          Names and logos belong to their projects, and showing one here
          doesn&apos;t mean the project endorses lpm. The{" "}
          <a
            href="https://angular.dev/press-kit"
            target="_blank"
            rel="noopener noreferrer"
            className={NOTE_LINK}
          >
            Angular logo
          </a>{" "}
          is by the Angular team at Google, used unchanged under{" "}
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            target="_blank"
            rel="noopener noreferrer"
            className={NOTE_LINK}
          >
            CC BY 4.0
          </a>
          .
        </p>
      </div>
    </section>
  );
}
