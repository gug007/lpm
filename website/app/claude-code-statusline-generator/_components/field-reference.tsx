import { SectionHeader } from "@/components/section-header";
import { CLAUDE_STATUSLINE_DOCS } from "@/app/claude-code-codex-statusline/_components/statusline-copy";
import {
  CLAUDE_DOT,
  TEXT_LINK,
} from "@/app/claude-code-codex-token-usage/_components/page-styles";
import { CLAUDE_ITEMS, type ClaudeVar } from "./claude-items";
import { FieldExample } from "./hero-field-example";
import { FIELD_GROUPS } from "./hero-field-data";

const readers = (reads?: ClaudeVar) =>
  reads ? CLAUDE_ITEMS.filter((item) => item.needs.includes(reads)) : [];

const ITEM_TAG =
  "inline-flex items-center rounded-md bg-[#D97757]/10 px-1.5 py-0.5 text-[11px] font-medium text-[#A8512F] dark:bg-[#D97757]/15 dark:text-[#F09978]";

export default function FieldReference() {
  return (
    <section id="fields" className="border-t border-gray-200 py-20 sm:py-24 dark:border-gray-800">
      <div className="mx-auto max-w-4xl px-6">
        <SectionHeader
          eyebrow="Reference"
          title="What Claude Code sends your script"
          description={
            <>
              Claude Code pipes a JSON object to the status line command on every
              update. These are the fields people use most; the full list is in{" "}
              <a href={CLAUDE_STATUSLINE_DOCS} target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>
                Claude Code&apos;s status line docs
              </a>
              .
            </>
          }
        />
        <div className="overflow-hidden rounded-2xl border border-gray-200 dark:border-gray-800">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-gray-200 bg-gray-50 px-5 py-3 text-xs text-gray-500 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-400">
            <span className="font-semibold uppercase tracking-wider">Field and what it holds</span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: CLAUDE_DOT }} />
              Generator items that read it
            </span>
          </div>
          <div className="divide-y divide-gray-200 dark:divide-gray-800">
            {FIELD_GROUPS.map((group) => (
              <div key={group.title}>
                <h3 className="px-5 pt-4 pb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  {group.title}
                </h3>
                <dl className="divide-y divide-gray-100 dark:divide-gray-800/70">
                  {group.fields.map((row) => (
                    <div
                      key={row.field}
                      className="grid gap-x-6 gap-y-1 px-5 py-3 md:grid-cols-[minmax(0,19rem)_minmax(0,1fr)]"
                    >
                      <dt className="font-mono text-[12.5px] leading-6 text-gray-900 [overflow-wrap:anywhere] dark:text-gray-100">
                        {row.field}
                      </dt>
                      <dd className="text-sm leading-6 text-gray-600 md:flex md:items-start md:justify-between md:gap-4 dark:text-gray-400">
                        <span>{row.what}</span>
                        {row.reads && (
                          <span className="mt-1 flex flex-wrap gap-1.5 md:mt-0.5 md:shrink-0 md:justify-end">
                            <span className="sr-only">Generator items that read it:</span>
                            {readers(row.reads).map((item) => (
                              <span key={item.id} className={ITEM_TAG}>
                                {item.label}
                              </span>
                            ))}
                          </span>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
          <FieldExample />
        </div>
      </div>
    </section>
  );
}
