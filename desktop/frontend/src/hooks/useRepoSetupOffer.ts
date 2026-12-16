import { useCallback, useEffect, useState } from "react";
import { RepoSetupOffer } from "../../bridge/commands";
import { dismissRepoSetup, repoSetupDismissed } from "../repoSetupDismissed";
import type { RepoSetup } from "../types";

/** What another dev tool's file in the project folder would add, asked again
 *  whenever the project's services change; null when there's nothing to offer,
 *  it was put off, or the host can't say. `settled` once the first answer is in. */
export function useRepoSetupOffer(projectName: string, servicesKey: string) {
  const [offer, setOffer] = useState<RepoSetup | null>(null);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    let current = true;
    RepoSetupOffer(projectName)
      .then((answer) => {
        if (current) setOffer(answer && !repoSetupDismissed(projectName, answer.file) ? answer : null);
      })
      .catch(() => current && setOffer(null))
      .finally(() => current && setSettled(true));
    return () => {
      current = false;
    };
  }, [projectName, servicesKey]);

  const notNow = useCallback(() => {
    if (offer) dismissRepoSetup(projectName, offer.file);
    setOffer(null);
  }, [projectName, offer]);

  return { offer, settled, notNow, clear: () => setOffer(null) };
}
