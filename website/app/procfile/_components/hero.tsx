import { ArrowDown } from "lucide-react";
import { HeroDownload } from "@/components/home/hero-download";

const CODE = "font-mono text-[0.9em]";

export default function Hero() {
  return (
    <section className="pb-[clamp(2rem,5vh,3.5rem)] pt-[clamp(5.5rem,12vh,8rem)] text-center">
      <div className="mx-auto max-w-4xl px-6">
        <p className="mb-5 text-xs font-medium uppercase tracking-[0.25em] text-gray-500 dark:text-gray-400">
          For Foreman, Overmind and PM2 users
        </p>
        <h1 className="text-balance bg-gradient-to-br from-gray-900 via-gray-800 to-gray-600 bg-clip-text text-[2.25rem] font-extrabold leading-[1.06] tracking-tight text-transparent sm:text-5xl md:text-[clamp(2.75rem,6.2vh,3.75rem)] dark:from-white dark:via-gray-100 dark:to-gray-400">
          Run your Procfile with a tab for every line
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-relaxed text-gray-600 sm:text-[17px] dark:text-gray-400">
          Add the folder, and lpm turns each line of{" "}
          <code className={CODE}>Procfile.dev</code> into a service you can
          read, stop and restart on its own. It is a free desktop app, with no
          tmux to install and nothing to change in your repo.
        </p>
        <div className="mt-[clamp(1.25rem,3vh,1.75rem)] flex justify-center">
          <HeroDownload source="procfile-hero" />
        </div>
        <a
          href="#commands"
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 px-3 py-2 text-sm font-medium text-gray-500 transition-colors hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
        >
          Find your command
          <ArrowDown className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>
    </section>
  );
}
