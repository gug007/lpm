import { findStack, servicesSummary, STACKS } from "@/lib/stacks";
import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt = "The services lpm writes when you add a project of this stack";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export function generateStaticParams() {
  return STACKS.map(({ slug }) => ({ stack: slug }));
}

export default async function Image({
  params,
}: {
  params: Promise<{ stack: string }>;
}) {
  const stack = findStack((await params).stack);
  return ogImage({
    headline: stack ? `Run ${stack.name} locally` : "Run any stack locally",
    subline: stack
      ? `Add the folder and lpm writes ${servicesSummary(stack)}.`
      : "",
    eyebrow: "Stacks",
  });
}
