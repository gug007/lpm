import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { STACKS_PATH } from "@/lib/links";

export function StackBreadcrumb({ name }: { name: string }) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1">
      <Link
        href={STACKS_PATH}
        className="transition-colors hover:text-gray-900 dark:hover:text-white"
      >
        Stacks
      </Link>
      <ChevronRight className="h-3 w-3" aria-hidden />
      <span>{name}</span>
    </nav>
  );
}
