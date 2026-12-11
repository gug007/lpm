import type { Metadata } from "next";
import { DownloadSafety } from "@/components/home/download-safety";
import { DESKTOP_SYSTEMS } from "@/lib/downloads";
import { DOWNLOAD_PATH } from "@/lib/links";
import { getReleaseSummary } from "@/lib/release-verification";
import { breadcrumbJsonLd, jsonLdString, webPageJsonLd } from "@/lib/structured-data";
import { Hero } from "./_components/hero";
import { Install } from "./_components/install";
import { MoreWays } from "./_components/more-ways";

const TITLE = `Download lpm for ${DESKTOP_SYSTEMS}`;
const DESCRIPTION =
  "Download the latest lpm for Mac (Apple Silicon or Intel), Windows 11 and x86-64 Linux, with sizes, install steps, checksums and older versions. Free, no account.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  keywords: [
    "lpm download",
    "download lpm",
    "install lpm",
    "lpm desktop app",
    "lpm for mac",
    "lpm for windows",
    "lpm for linux",
  ],
  alternates: { canonical: DOWNLOAD_PATH },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: DOWNLOAD_PATH,
    siteName: "lpm",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

const structuredData = [
  webPageJsonLd({ title: TITLE, description: DESCRIPTION, path: DOWNLOAD_PATH }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Download", path: DOWNLOAD_PATH },
  ]),
];

export default async function DownloadPage() {
  const release = await getReleaseSummary();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <Hero release={release} />
      <Install />
      <MoreWays />
      <section className="pb-20 sm:pb-24">
        <div className="mx-auto max-w-3xl px-6">
          <h2 className="sr-only">Checksums, privacy and removal</h2>
          <DownloadSafety className="" />
        </div>
      </section>
    </>
  );
}
