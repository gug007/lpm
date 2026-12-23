import Link from "next/link";
import { AppStoreButton } from "@/components/app-store-button";
import { GooglePlayButton } from "@/components/google-play-button";
import { StoreQr } from "@/components/store-qr";
import { MOBILE_PATH } from "@/lib/links";

// On a computer the code leads, since a store badge there opens a page the phone
// can't use. A phone gets the badges alone.
export function DevicesStores() {
  return (
    <div className="mt-12 flex flex-col items-center gap-3 text-center sm:mt-14">
      <div className="md:flex md:items-center md:gap-6 md:rounded-[22px] md:border md:border-gray-200 md:bg-white md:py-5 md:pl-5 md:pr-8 md:text-left dark:md:border-gray-800 dark:md:bg-white/[0.03]">
        <StoreQr className="hidden h-28 w-28 shrink-0 rounded-xl md:block" />
        <div>
          <p className="hidden md:block">
            <span className="block text-xl font-bold tracking-tight text-gray-900 dark:text-white">
              Point your phone’s camera here
            </span>
            <span className="mt-1 block text-[15px] text-gray-600 dark:text-gray-400">
              It opens lpm Link in your phone’s store. Or get it from:
            </span>
          </p>
          <div className="flex flex-col items-center gap-4 md:mt-3.5 md:flex-row md:gap-3 md:[zoom:0.8]">
            <AppStoreButton source="home-devices" />
            <GooglePlayButton source="home-devices" />
          </div>
        </div>
      </div>
      <p className="text-balance text-[13px] text-gray-500 dark:text-gray-400">
        lpm Link for iPhone, iPad and Android, with an Apple Watch app. Scan
        one QR code to pair it with your computer.{" "}
        <Link
          href={MOBILE_PATH}
          className="whitespace-nowrap font-medium text-gray-700 underline decoration-gray-300 underline-offset-4 transition-colors hover:text-gray-900 hover:decoration-current dark:text-gray-300 dark:decoration-gray-600 dark:hover:text-white"
        >
          See the phone app
        </Link>
      </p>
    </div>
  );
}
