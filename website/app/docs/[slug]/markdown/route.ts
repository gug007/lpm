import {
  docsPageMarkdown,
  markdownResponse,
} from "@/components/docs/markdown/docs-markdown";
import { DOCS_PAGES, docsPath, findDocsPage } from "@/lib/docs-pages";

// Served at /docs/<slug>.md through the rewrite in next.config.ts.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return DOCS_PAGES.map(({ slug }) => ({ slug }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const page = findDocsPage((await params).slug);
  if (!page) return new Response("Not found", { status: 404 });
  return markdownResponse(await docsPageMarkdown(page), docsPath(page.slug));
}
