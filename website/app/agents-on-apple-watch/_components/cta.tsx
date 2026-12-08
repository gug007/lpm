import { AppStoreButton } from "@/components/app-store-button";
import { GithubLink } from "@/components/github-link";
import { HeroDownload } from "@/components/home/hero-download";

export default function Cta() {
  return (
    <section id="download" className="scroll-mt-20 py-20 text-center sm:py-24">
      <div className="mx-auto max-w-3xl px-6">
        <h2 className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-600 bg-clip-text text-3xl leading-[1.1] font-extrabold tracking-tight text-transparent sm:text-5xl dark:from-white dark:via-gray-100 dark:to-gray-400">
          Your agents keep working.
          <br className="hidden sm:block" /> You answer from your wrist.
        </h2>
        <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-gray-600 sm:text-lg dark:text-gray-400">
          Download lpm for your computer, get lpm Link for your iPhone, and the Watch app comes with it.
        </p>
        <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row sm:items-start">
          <AppStoreButton source="watch-cta" />
          <HeroDownload source="watch-cta" />
        </div>
        <div className="mt-8">
          <GithubLink
            source="watch-cta"
            className="inline-flex items-center gap-1.5 text-[13px] text-gray-500 transition-colors duration-200 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
          />
        </div>
      </div>
    </section>
  );
}
