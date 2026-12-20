import { useEffect, useRef, useState } from "react";
import { MergePullRequest, MergePullRequestWhenReady } from "../../bridge/commands";
import { toast } from "../notifications/toast";
import { prWords } from "../gitForge";
import {
  allowedMethods,
  mergeMode,
  mergeStatus,
  pickMethod,
  saveMergeMethod,
  savedMergeMethod,
  type MergeMode,
  type MergeStatus,
} from "../prMerge";
import { usePrMergeWatch } from "../store/prMergeWatch";
import type { PrMergeMethod, PullRequestMergeInfo } from "../types";

export interface PrMergeAction {
  status: MergeStatus;
  /** What the button does now; null while nothing can merge it. */
  mode: MergeMode | null;
  method: PrMergeMethod;
  methods: PrMergeMethod[];
  /** There is something to choose behind the button's arrow. */
  hasMenu: boolean;
  choosing: boolean;
  setChoosing: (open: boolean) => void;
  chooseMode: (mode: MergeMode | null) => void;
  chooseMethod: (method: PrMergeMethod) => void;
  deleteBranch: boolean;
  setDeleteBranch: (on: boolean) => void;
  busy: boolean;
  error: string | null;
  run: () => void;
}

/** Merging `info` from a button: what was picked, and the merge itself, now or
 *  by lpm once the checks pass. `onMerged` hears of one that went through, also
 *  after the button is gone; how a wait goes arrives as `PR_MERGE_WATCH_EVENT`. */
export function usePrMergeAction(
  info: PullRequestMergeInfo,
  projectPath: string,
  onMerged: (deletedBranch: boolean) => void,
): PrMergeAction {
  const [method, setMethod] = useState<PrMergeMethod>(() => pickMethod(info.merge.methods, savedMergeMethod()));
  const [picked, setPicked] = useState<MergeMode | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [deleteBranch, setDeleteBranch] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const words = prWords(info);
  const methods = allowedMethods(info.merge.methods);
  const status = mergeStatus(info);
  const mode = mergeMode(status, picked);

  const fail = (err: unknown) => {
    const message = String(err).trim() || `${words.site} didn't merge it.`;
    if (!mounted.current) {
      toast.error(`Couldn't merge ${words.ref(info.number)}`, { description: message });
      return;
    }
    setBusy(false);
    setError(message);
  };

  const run = () => {
    if (!mode) return;
    setBusy(true);
    setError(null);
    setChoosing(false);
    const deletes = info.merge.deletesBranch || deleteBranch;
    if (mode === "wait") {
      MergePullRequestWhenReady(projectPath, info.number, info.title, method, deletes, status.bypass)
        .then(() => {
          usePrMergeWatch.getState().apply({
            path: projectPath,
            number: info.number,
            title: info.title,
            method,
            deleteBranch: deletes,
            bypass: status.bypass,
            state: "waiting",
            deletedBranch: false,
          });
          if (mounted.current) setBusy(false);
        })
        .catch(fail);
      return;
    }
    MergePullRequest(projectPath, info.number, method, info.merge.head, deletes, mode === "bypass")
      .then(onMerged)
      .catch(fail);
  };

  return {
    status,
    mode,
    method,
    methods,
    hasMenu: methods.length > 1 || (status.wait && status.now) || status.bypass,
    choosing,
    setChoosing,
    chooseMode: (next) => {
      setPicked(next);
      setChoosing(false);
    },
    chooseMethod: (next) => {
      setMethod(next);
      saveMergeMethod(next);
      setChoosing(false);
    },
    deleteBranch,
    setDeleteBranch,
    busy,
    error,
    run,
  };
}
