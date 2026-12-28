import { useEffect, useState, type ComponentType } from "react";
import type { AskInFullProps } from "./AskInFull";

let Loaded: ComponentType<AskInFullProps> | null = null;

/** Fetches the code of a question in full, ahead of its first one. */
export async function loadAskInFull(): Promise<void> {
  Loaded ??= (await import("./AskInFull")).AskInFull;
}

/** A question in full, its code fetched when first needed: it draws what the
 *  chat does, which the sidebar has no other need of. Not a lazy component, as
 *  React holds back for 300 ms what comes in place of a fallback. */
export function AskInFullLoaded(props: AskInFullProps) {
  const [loaded, setLoaded] = useState(Loaded !== null);
  useEffect(() => {
    if (loaded) return;
    let alive = true;
    void loadAskInFull().then(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, [loaded]);
  return Loaded && <Loaded {...props} />;
}
