import { useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { toast } from "../notifications/toast";
import { IS_MIRROR_WINDOW } from "../mirror";
import {
  parseSshEnvMismatch,
  parseSshUndeliverable,
  sshHostOf,
  sshStatusWarningText,
  type SshStatusWarning,
} from "../sshEnvMismatch";

const toastId = ({ host, problem }: SshStatusWarning) => `ssh-status:${problem}:${host}`;

// Warns when an SSH host's agents can't get their status to lpm (see
// sshEnvMismatch.ts). The warning stays until it is closed, or until a status
// comes through after all. Each server and problem is told once per app run:
// `told` also guards against re-mounts. Main window only — a mirror window
// would double-toast.
export function useSshStatusWarnings(): void {
  const told = useRef(new Map<string, SshStatusWarning>());

  useEffect(() => {
    if (IS_MIRROR_WINDOW) return;
    const warnOnce = (w: SshStatusWarning | null) => {
      if (!w || told.current.has(toastId(w))) return;
      told.current.set(toastId(w), w);
      const { title, description } = sshStatusWarningText(w);
      toast.warning(title, { id: toastId(w), description });
    };
    const unlistens = [
      listen("ssh-env-mismatch", (event) => warnOnce(parseSshEnvMismatch(event.payload))),
      listen("ssh-status-undeliverable", (event) => warnOnce(parseSshUndeliverable(event.payload))),
      listen("ssh-status-ok", (event) => {
        const host = sshHostOf(event.payload);
        for (const [id, w] of told.current) {
          if (w.host === host) toast.dismiss(id);
        }
      }),
    ];
    return () => {
      for (const unlisten of unlistens) void unlisten.then((un) => un()).catch(() => {});
    };
  }, []);
}
