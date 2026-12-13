"use client";

import { ArrowUpRight, FileText, MessageSquareText } from "lucide-react";
import { trackDocsMarkdown, type DocsMarkdownAction } from "@/lib/analytics";
import { SITE_URL } from "@/lib/links";

const ASSISTANTS = [
  { action: "claude", name: "Claude", askUrl: "https://claude.ai/new?q=" },
  { action: "chatgpt", name: "ChatGPT", askUrl: "https://chatgpt.com/?q=" },
] as const;

// The assistant fetches the page itself, so the prompt names lpm.cx even when
// the site runs elsewhere.
const prompt = (markdownPath: string): string =>
  encodeURIComponent(`Read ${SITE_URL}${markdownPath} so you can answer questions about lpm.`);

export function OpenInMenu({
  id,
  open,
  markdownPath,
  onPick,
}: {
  id: string;
  open: boolean;
  markdownPath: string;
  onPick: () => void;
}) {
  const items = [
    ...ASSISTANTS.map(({ action, name, askUrl }) => ({
      action,
      href: askUrl + prompt(markdownPath),
      label: `Open in ${name}`,
      note: "Ask questions about this page",
    })),
    {
      action: "view" as DocsMarkdownAction,
      href: markdownPath,
      label: "View as Markdown",
      note: "This page as plain text for agents",
    },
  ];

  return (
    <div
      id={id}
      hidden={!open}
      className="absolute left-0 top-full z-30 mt-2 w-[min(17rem,calc(100vw-3rem))] rounded-xl border border-gray-200 bg-white p-1.5 text-left shadow-xl shadow-gray-900/10 sm:left-auto sm:right-0 dark:border-gray-800 dark:bg-[#161616] dark:shadow-black/40"
    >
      <ul>
        {items.map(({ action, href, label, note }) => {
          const external = action !== "view";
          const Icon = external ? MessageSquareText : FileText;
          return (
            <li key={action}>
              <a
                href={href}
                {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                onClick={() => {
                  trackDocsMarkdown(action);
                  onPick();
                }}
                className="flex items-start gap-3 rounded-lg px-2.5 py-2 transition-colors hover:bg-gray-100 focus-visible:bg-gray-100 dark:hover:bg-white/[0.06] dark:focus-visible:bg-white/[0.06]"
              >
                <Icon
                  aria-hidden
                  className="mt-0.5 h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-gray-900 dark:text-gray-100">
                    {label}
                  </span>
                  <span className="block text-[12px] text-gray-500 dark:text-gray-400">
                    {note}
                  </span>
                </span>
                {external && (
                  <ArrowUpRight
                    aria-hidden
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-gray-500"
                  />
                )}
                {external && <span className="sr-only"> (opens in a new tab)</span>}
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
