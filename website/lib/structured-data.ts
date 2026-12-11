import { APP_STORE_URL, PLAY_STORE_URL, SITE_URL } from "@/lib/links";
import sitemapDates from "@/lib/sitemap-dates.json";
import { LESSON_CHAPTERS } from "@/lib/youtube-chapters";
import {
  youtubeEmbedUrl,
  youtubeLesson,
  youtubeThumbnailUrl,
  youtubeWatchUrl,
  type YouTubeLessonId,
} from "@/lib/youtube-lessons";

const absoluteUrl = (path: string): string =>
  path === "/" ? SITE_URL : `${SITE_URL}${path}`;

export const jsonLdString = (data: unknown): string =>
  JSON.stringify(data).replace(/</g, "\\u003c");

export const APP_ID = `${SITE_URL}/#app`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

const contentDates: Record<string, string> = sitemapDates;

type WebPageInput = {
  title: string;
  description: string;
  path: string;
  about?: string[];
  dateModified?: string;
};

export function webPageJsonLd({
  title,
  description,
  path,
  about,
  dateModified,
}: WebPageInput) {
  const url = absoluteUrl(path);
  const modified = dateModified ?? contentDates[path];
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    name: title,
    url,
    description,
    ...(modified ? { dateModified: modified } : {}),
    isPartOf: { "@id": WEBSITE_ID },
    about: { "@id": APP_ID },
    ...(about?.length ? { keywords: about.join(", ") } : {}),
  };
}

type FaqItem = {
  question: string;
  answer: string;
};

export function faqJsonLd(items: FaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(({ question, answer }) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: {
        "@type": "Answer",
        text: answer,
      },
    })),
  };
}

const isoDuration = (seconds: number): string =>
  `PT${Math.floor(seconds / 60)}M${seconds % 60}S`;

export function youtubeLessonJsonLd(lesson: YouTubeLessonId) {
  const { id, name, description, uploadDate } = youtubeLesson(lesson);
  const { seconds, chapters } = LESSON_CHAPTERS[lesson];
  const url = youtubeWatchUrl(id);
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name,
    description,
    url,
    embedUrl: youtubeEmbedUrl(id),
    thumbnailUrl: youtubeThumbnailUrl(id),
    uploadDate,
    duration: isoDuration(seconds),
    hasPart: chapters.map(([start, clipName], i) => ({
      "@type": "Clip",
      name: clipName,
      startOffset: start,
      endOffset: chapters[i + 1]?.[0] ?? seconds,
      url: `${url}&t=${start}s`,
    })),
  };
}

type BreadcrumbItem = {
  name: string;
  path: string;
};

export function breadcrumbJsonLd(items: BreadcrumbItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

type ItemListEntry = {
  name: string;
  path: string;
  description: string;
};

export function itemListJsonLd(items: ItemListEntry[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      url: absoluteUrl(item.path),
      description: item.description,
    })),
  };
}

const MOBILE_APPS = {
  iOS: { id: "ios-app", url: APP_STORE_URL },
  Android: { id: "android-app", url: PLAY_STORE_URL },
} as const;

export function mobileAppJsonLd({
  os,
  description,
}: {
  os: keyof typeof MOBILE_APPS;
  description: string;
}) {
  const { id, url } = MOBILE_APPS[os];
  return {
    "@context": "https://schema.org",
    "@type": "MobileApplication",
    "@id": `${SITE_URL}/#${id}`,
    name: "lpm Link",
    description,
    operatingSystem: os,
    applicationCategory: "DeveloperApplication",
    url,
    downloadUrl: url,
    isRelatedTo: { "@id": APP_ID },
    publisher: { "@id": `${SITE_URL}/#publisher` },
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  };
}
