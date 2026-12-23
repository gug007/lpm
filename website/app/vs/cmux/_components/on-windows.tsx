import Image from "next/image";
import Link from "next/link";
import { LINUX_TERMINAL_DEVELOPERS_PATH } from "@/lib/links";
import windowsShot from "@/public/screenshots/lpm-windows-11.png";

export default function OnWindows() {
  return (
    <section className="pb-16 sm:pb-20">
      <figure className="mx-auto max-w-4xl px-6">
        <Image
          src={windowsShot}
          alt="lpm on Windows 11 with a sample project running: the project list on the left, and the web and api servers with their output on the right"
          unoptimized
          className="h-auto w-full rounded-2xl border border-gray-200 dark:border-gray-800"
        />
        <figcaption className="mt-4 text-center text-sm leading-relaxed text-gray-500 dark:text-gray-400">
          lpm on Windows 11, with a sample project&apos;s two servers running.
          It looks the same on{" "}
          <Link
            href={LINUX_TERMINAL_DEVELOPERS_PATH}
            className="underline underline-offset-2 hover:text-gray-900 dark:hover:text-white"
          >
            Linux
          </Link>
          .
        </figcaption>
      </figure>
    </section>
  );
}
