import { useEffect, useState } from "react";
import { GitStatus } from "../../bridge/commands";
import { useAppStore } from "../store/app";
import { videoSubjects, type VideoSubject } from "../videoSubjects";

interface GitFacts {
  gitRepo: boolean;
  changed: number;
}

const NO_GIT: GitFacts = { gitRepo: false, changed: 0 };

// The subjects an empty field can ask a video about in one terminal. The
// working tree is read each time the field turns idle in video mode, so the
// list is fresh by the time Send's menu opens, and never polled.
export function useVideoSubjects(idle: boolean, cwd: string, projectName: string): VideoSubject[] {
  const [git, setGit] = useState<GitFacts>(NO_GIT);
  const appRunning = useAppStore((s) => {
    const p = s.projects.find((x) => x.name === projectName);
    return !!p?.running && p.services.some((svc) => !svc.exited);
  });

  useEffect(() => {
    if (!idle || !cwd) return;
    let live = true;
    GitStatus(cwd)
      .then((s: { isGitRepo?: boolean; uncommitted?: number }) => {
        if (live) setGit({ gitRepo: !!s?.isGitRepo, changed: s?.uncommitted ?? 0 });
      })
      .catch(() => {
        if (live) setGit(NO_GIT);
      });
    return () => {
      live = false;
    };
  }, [idle, cwd]);

  return videoSubjects({ ...git, appRunning });
}
