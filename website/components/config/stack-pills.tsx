import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CHIP_OFF } from "@/components/chip-styles";
import { stackPath, STACKS_PATH } from "@/lib/links";
import { findStack, STACKS } from "@/lib/stacks";

const PILL =
  "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors";

export const STACK_LINKS = [
  ...["vite", "django", "fastapi", "rails", "laravel", "go", "docker-compose"].map((slug) => {
    const stack = findStack(slug);
    if (!stack) throw new Error(`No stack "${slug}" for the pills on the Recipes page`);
    return { href: stackPath(slug), label: stack.name };
  }),
  { href: STACKS_PATH, label: `All ${STACKS.length} stacks` },
];

export function StackPills() {
  return (
    <ul className="mt-3.5 flex flex-wrap gap-2">
      {STACK_LINKS.map(({ href, label }) => {
        const all = href === STACKS_PATH;
        return (
          <li key={href}>
            <Link
              href={href}
              className={`${PILL} ${
                all
                  ? "border-gray-900 text-gray-900 hover:bg-gray-100 dark:border-gray-300 dark:text-white dark:hover:bg-white/[0.08]"
                  : CHIP_OFF
              }`}
            >
              {label}
              {all && <ArrowRight className="h-3.5 w-3.5" aria-hidden />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
