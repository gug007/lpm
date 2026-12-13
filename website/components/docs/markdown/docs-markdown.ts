import type { ComponentType } from "react";
import { DOCS_PAGES, docsPath, type DocsPage } from "@/lib/docs-pages";
import { DOCS_PATH, SITE_URL } from "@/lib/links";
import { llmsIntro } from "@/lib/llms-txt";
import { DOCS_CONTENT } from "../docs-content";
import { DocsOverview } from "../docs-overview";
import { readTree } from "./read-tree";
import { writeMarkdown } from "./write-markdown";

// A page's Markdown names its address under the title, so a copy pasted into
// a chat still says where it came from.
async function pageMarkdown(Content: ComponentType, path: string): Promise<string> {
  const pageUrl = `${SITE_URL}${path}`;
  const blocks = writeMarkdown(await readTree(Content), pageUrl).split("\n\n");
  const title = blocks.findIndex((block) => block.startsWith("# "));
  blocks.splice(title + 1, 0, `Source: ${pageUrl}`);
  return blocks.join("\n\n");
}

export const docsPageMarkdown = (page: DocsPage): Promise<string> =>
  pageMarkdown(DOCS_CONTENT[page.slug], docsPath(page.slug));

export const docsOverviewMarkdown = (): Promise<string> =>
  pageMarkdown(DocsOverview, DOCS_PATH);

// What lpm is, then every docs page in the sidebar's order.
export async function buildLlmsFullTxt(): Promise<string> {
  const pages = await Promise.all([
    docsOverviewMarkdown(),
    ...DOCS_PAGES.map(docsPageMarkdown),
  ]);
  return [llmsIntro().join("\n"), ...pages.map((page) => page.trimEnd())].join(
    "\n\n---\n\n",
  ) + "\n";
}

export function markdownResponse(markdown: string, path: string): Response {
  return new Response(markdown, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      Link: `<${SITE_URL}${path}>; rel="canonical"`,
    },
  });
}
