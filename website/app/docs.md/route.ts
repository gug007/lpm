import {
  docsOverviewMarkdown,
  markdownResponse,
} from "@/components/docs/markdown/docs-markdown";
import { DOCS_PATH } from "@/lib/links";

export const dynamic = "force-static";

export async function GET() {
  return markdownResponse(await docsOverviewMarkdown(), DOCS_PATH);
}
