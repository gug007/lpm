import { useCallback, useEffect, useRef, useState } from "react";
import { CancelSSHListFolders, SSHListFolders } from "../../bridge/commands";
import type { FolderListing } from "../components/FolderListModal";
import type { SetupNeed } from "../peer/serverSetup";
import type { SshTarget } from "../peer/sshTarget";
import type { SshIdentity } from "../peer/usePeerState";
import { errorText } from "./useJobCommands";

// sshfolders.rs: the folders, or what stands between lpm and them.
interface Answer {
  listing?: FolderListing & { note?: string };
  needs?: SetupNeed;
  identity?: SshIdentity | null;
}

// The folders on a server, asked for one level at a time over SSH. Whatever is
// being asked is dropped when another folder is opened or the list closes.
export function useSshFolders(ssh: SshTarget) {
  const [listing, setListing] = useState<Answer["listing"] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [need, setNeed] = useState<SetupNeed | null>(null);
  const [identity, setIdentity] = useState<SshIdentity | null>(null);
  const asked = useRef<string | null>(null);
  const last = useRef({ path: "", orHome: true });
  const server = useRef(ssh);
  server.current = ssh;

  const stop = useCallback(() => {
    const id = asked.current;
    asked.current = null;
    if (id) void CancelSSHListFolders(id).catch(() => {});
  }, []);
  useEffect(() => stop, [stop]);

  const ask = useCallback(
    async (path: string, orHome: boolean, trustHost: boolean) => {
      stop();
      const id = crypto.randomUUID();
      asked.current = id;
      last.current = { path, orHome };
      setLoading(true);
      setError("");
      setNeed(null);
      setIdentity(null);
      try {
        const answer: Answer = await SSHListFolders(id, server.current, path, orHome, trustHost);
        if (asked.current !== id) return;
        if (answer.listing) setListing(answer.listing);
        setNeed(answer.needs ?? null);
        setIdentity(answer.identity ?? null);
      } catch (err) {
        if (asked.current === id) setError(errorText(err));
      } finally {
        if (asked.current === id) {
          asked.current = null;
          setLoading(false);
        }
      }
    },
    [stop],
  );

  return {
    listing,
    loading,
    error,
    need,
    identity,
    // The folder already typed in the form, or the home folder when it isn't there.
    start: useCallback((path: string) => ask(path, true, false), [ask]),
    openFolder: useCallback((path: string) => ask(path, false, false), [ask]),
    retry: useCallback(() => ask(last.current.path, last.current.orHome, false), [ask]),
    trust: useCallback(() => ask(last.current.path, last.current.orHome, true), [ask]),
  };
}
