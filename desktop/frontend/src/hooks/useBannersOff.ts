import { useEffect, useState } from "react";
import { BannersKeptOff } from "../../bridge/commands";
import type { BannersOff } from "../bannerTest";

/** What keeps lpm's banners off in the system's settings, asked when the page
 *  opens and again on the way back to lpm, since that's where it is changed. */
export function useBannersOff(): BannersOff | null {
  const [off, setOff] = useState<BannersOff | null>(null);
  useEffect(() => {
    let wanted = true;
    const ask = () =>
      void BannersKeptOff()
        .catch(() => null)
        .then((how) => wanted && setOff(how));
    ask();
    window.addEventListener("focus", ask);
    return () => {
      wanted = false;
      window.removeEventListener("focus", ask);
    };
  }, []);
  return off;
}
