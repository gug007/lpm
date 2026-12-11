import { buildDocsIndex } from "@/components/docs/search/build-index";

export const dynamic = "force-static";

export async function GET() {
  return Response.json(await buildDocsIndex());
}
