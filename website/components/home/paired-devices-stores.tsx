import Link from "next/link";
import { AppStoreButton } from "@/components/app-store-button";
import { GooglePlayButton } from "@/components/google-play-button";
import { StoreScan } from "@/components/store-scan";
import { MOBILE_PATH } from "@/lib/links";

export function DevicesStores() {
  return (
    <div className="mt-12 flex flex-col items-center gap-3 text-center sm:mt-14">
      <div className="flex flex-col items-center gap-4 md:flex-row">
        <AppStoreButton source="home-devices" />
        <GooglePlayButton source="home-devices" />
        <StoreScan />
      </div>
      <p className="text-pretty text-[13px] text-gray-500 dark:text-gray-400">
        lpm Link for iPhone, iPad and Android, with an Apple Watch app. Scan
        one QR code to pair it with your computer.{" "}
        <Link
          href={MOBILE_PATH}
          className="font-medium text-gray-700 underline decoration-gray-300 underline-offset-4 transition-colors hover:text-gray-900 hover:decoration-current dark:text-gray-300 dark:decoration-gray-600 dark:hover:text-white"
        >
          See the phone app
        </Link>
      </p>
    </div>
  );
}
