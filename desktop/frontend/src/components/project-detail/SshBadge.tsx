import { Server } from "lucide-react";
import { NAME_BADGE } from "./nameBadge";

// The server an SSH project runs on, as its config names it. A host written as
// user@host shows only the host.
export function SshBadge({ host }: { host: string }) {
  const server = host.slice(host.lastIndexOf("@") + 1);
  return (
    <span title={`Runs on ${server || "a server"} over SSH`} className={`${NAME_BADGE} group-data-[no-ssh]/title:hidden`}>
      <Server size={11} aria-hidden />
      <span className="flex">
        SSH
        {server && (
          <span className="overflow-hidden group-data-[no-host]/title:max-w-0">
            <span className="block w-max max-w-[14rem] truncate whitespace-pre">{` · ${server}`}</span>
          </span>
        )}
      </span>
    </span>
  );
}
