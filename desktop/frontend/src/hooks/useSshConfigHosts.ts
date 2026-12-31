import { useEffect, useState } from "react";
import { ListSSHHosts } from "../../bridge/commands";
import type { main } from "../../bridge/models";

// The servers in this computer's SSH config, read each time `active` turns on.
export function useSshConfigHosts(active: boolean): main.SSHConfigHost[] {
  const [hosts, setHosts] = useState<main.SSHConfigHost[]>([]);
  useEffect(() => {
    if (!active) return;
    let left = false;
    ListSSHHosts()
      .then((list: main.SSHConfigHost[] | null) => {
        if (!left) setHosts(list ?? []);
      })
      .catch(() => {});
    return () => {
      left = true;
    };
  }, [active]);
  return hosts;
}
