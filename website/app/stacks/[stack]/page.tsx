import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CODE } from "@/components/prose";
import { RelatedPages, type RelatedLink } from "@/components/related-pages";
import { Cta } from "@/components/vs/cta";
import { withCode } from "@/components/with-code";
import { docsPath } from "@/lib/docs-pages";
import { PARALLEL_PATH, STACKS_PATH, stackPath } from "@/lib/links";
import { findStack, STACKS, stacksIn, type Stack } from "@/lib/stacks";
import {
  breadcrumbJsonLd,
  jsonLdString,
  webPageJsonLd,
} from "@/lib/structured-data";
import { DetectedConfig } from "../_components/detected-config";
import { StackBreadcrumb } from "../_components/stack-breadcrumb";
import { stackGuide } from "../_components/stack-guide";
import { StacksPageHero } from "../_components/stacks-page-hero";
import { StackNextSteps } from "../_components/stack-next-steps";
import { StackProblems } from "../_components/stack-problems";

type Props = { params: Promise<{ stack: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return STACKS.map(({ slug }) => ({ stack: slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const stack = findStack((await params).stack);
  if (!stack) return {};
  const path = stackPath(stack.slug);
  return {
    title: stack.metaTitle,
    description: stack.description,
    keywords: stack.keywords,
    alternates: { canonical: path },
    openGraph: {
      title: stack.metaTitle,
      description: stack.description,
      type: "article",
      url: path,
      siteName: "lpm",
    },
    twitter: {
      card: "summary_large_image",
      title: stack.metaTitle,
      description: stack.description,
    },
  };
}

function related(stack: Stack): RelatedLink[] {
  const siblings = stacksIn(stack.group)
    .filter((s) => s.slug !== stack.slug)
    .slice(0, 2)
    .map((s) => ({
      href: stackPath(s.slug),
      title: `Run ${s.name} locally`,
      description: s.description,
    }));
  const more: RelatedLink[] = [
    stackGuide(stack),
    {
      href: STACKS_PATH,
      title: "Every stack lpm detects",
      description: "The config lpm writes for each one, side by side.",
    },
    {
      href: docsPath("detection"),
      title: "Service detection in the docs",
      description: "Where lpm looks, how it names services, and its limits.",
    },
    {
      href: docsPath("services"),
      title: "Services in the docs",
      description: "Every field a service takes, from dependsOn to ready checks.",
    },
    {
      href: PARALLEL_PATH,
      title: "Run Claude Code in parallel",
      description: "Give each agent its own copy of the app, services and all.",
    },
  ];
  return [...siblings, ...more].slice(0, 6);
}

export default async function StackPage({ params }: Props) {
  const stack = findStack((await params).stack);
  if (!stack) notFound();
  const path = stackPath(stack.slug);
  const structuredData = [
    webPageJsonLd({
      title: stack.metaTitle,
      description: stack.description,
      path,
      about: stack.keywords,
    }),
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Stacks", path: STACKS_PATH },
      { name: stack.name, path },
    ]),
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <StacksPageHero
        eyebrow={<StackBreadcrumb name={stack.name} />}
        title={stack.title}
        intro={withCode(stack.intro, CODE)}
        source="stack-hero"
        jumpHref="#detected"
        jumpLabel="See what lpm writes"
      />
      <DetectedConfig stack={stack} />
      {stack.problems.length > 0 && (
        <StackProblems name={stack.name} problems={stack.problems} />
      )}
      <StackNextSteps stack={stack} />
      <RelatedPages links={related(stack)} />
      <Cta
        title={`Run your ${stack.name} app with one click.`}
        description="Download lpm, add the folder, press Start. Nothing in your repo changes."
        downloadSource="stack-cta"
      />
    </>
  );
}
