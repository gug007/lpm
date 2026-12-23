import type { Metadata } from "next";
import { BeforeAfter } from "@/components/home/before-after";
import { ChatView } from "@/components/home/chat-view";
import { Contributors } from "@/components/home/contributors";
import { CtaBand } from "@/components/home/cta-band";
import { DemoSection } from "@/components/home/demo";
import { DownloadSafety } from "@/components/home/download-safety";
import { Downloads } from "@/components/home/downloads";
import { Features } from "@/components/home/features";
import { Hero } from "@/components/home/hero";
import { HomeFaq } from "@/components/home/home-faq";
import { OVERVIEW_LESSON } from "@/components/home/lesson-data";
import { PairedDevices } from "@/components/home/paired-devices";
import { ParallelHighway } from "@/components/home/parallel-highway";
import { Personas } from "@/components/home/personas";
import { NEEDS_YOU_CLIP } from "@/components/home/phone-clip";
import { PhonePath } from "@/components/home/phone-path";
import { PhoneWrapUp } from "@/components/home/phone-wrap-up";
import { WhoSeesPassword } from "@/components/home/who-sees-password";
import { getReleaseSummary } from "@/lib/release-verification";
import { jsonLdString, youtubeLessonJsonLd } from "@/lib/structured-data";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

const structuredData = [youtubeLessonJsonLd(OVERVIEW_LESSON.lesson)];

export default async function HomePage() {
  const release = await getReleaseSummary();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <Hero />
      <DemoSection
        firstScreen
        lesson={OVERVIEW_LESSON.lesson}
        clip={NEEDS_YOU_CLIP}
      />
      <ParallelHighway />
      <Personas />
      <PhonePath summary={<PhoneWrapUp />}>
        <BeforeAfter />
        <ChatView />
        <WhoSeesPassword />
        <CtaBand tight />
        <PairedDevices />
        <Features />
        <HomeFaq />
        <Contributors />
        <Downloads release={release}>
          <DownloadSafety />
        </Downloads>
      </PhonePath>
    </>
  );
}
