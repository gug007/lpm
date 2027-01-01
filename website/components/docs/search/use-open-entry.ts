"use client";

import { useRouter } from "next/navigation";

// Goes to a page a search found, in a new tab for a ⌘ or Ctrl click.
export function useOpenEntry(leave: () => void) {
  const router = useRouter();
  return (href: string, newTab: boolean) => {
    if (newTab) {
      window.open(href, "_blank", "noopener");
      return;
    }
    leave();
    router.push(href);
  };
}
