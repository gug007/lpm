import { useState, type ReactNode } from "react";
import { FileCode2 } from "lucide-react";
import { AddRepoSetup } from "../../../bridge/commands";
import { useRepoSetupOffer } from "../../hooks/useRepoSetupOffer";
import { toast } from "../../notifications/toast";
import type { ServiceInfo } from "../../types";
import { BarButton } from "../BarButton";

interface RepoSetupBarProps {
  projectName: string;
  services: ServiceInfo[];
  // Shown instead once the folder turns out to have no such file.
  otherwise?: ReactNode;
}

// A folder another dev tool already runs (Solo's solo.yml, Claude's
// .claude/launch.json, Paradev's .paradev/config.json): offers the services it
// lists, and adds them only once the user says so, since they're the repo's own
// commands.
export function RepoSetupBar({ projectName, services, otherwise = null }: RepoSetupBarProps) {
  const servicesKey = services.map((s) => `${s.name}=${s.configCmd ?? s.cmd}@${s.cwd}`).join("\n");
  const { offer, settled, notNow, clear } = useRepoSetupOffer(projectName, servicesKey);
  const [reviewing, setReviewing] = useState(false);
  const [adding, setAdding] = useState(false);
  if (!offer) return settled ? otherwise : null;
  const count = offer.services.length;
  const noun = count === 1 ? "service" : "services";

  const add = async () => {
    setAdding(true);
    try {
      const added = await AddRepoSetup(projectName);
      clear();
      if (added.length) toast.success(`Added ${added.length} ${added.length === 1 ? "service" : "services"} from ${offer.file}: ${added.join(", ")}`);
    } catch (err) {
      toast.error(`Couldn't add the services from ${offer.file}`, { description: String(err) });
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="mt-1 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)]/40 px-3 py-1.5 text-[12px]">
      <div className="flex items-center gap-2.5">
        <FileCode2 size={13} className="shrink-0 text-[var(--accent-cyan)]" />
        <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]">
          This folder has {offer.tool}'s <span className="font-mono">{offer.file}</span>. Add{" "}
          {count === 1 ? "the service" : `the ${count} services`} it runs?
        </span>
        <BarButton aria-expanded={reviewing} onClick={() => setReviewing((v) => !v)}>
          {reviewing ? "Hide" : "Review"}
        </BarButton>
        <BarButton onClick={notNow}>Not now</BarButton>
        <BarButton strong disabled={adding} onClick={() => void add()}>
          Add {count} {noun}
        </BarButton>
      </div>
      {reviewing && (
        <dl className="mt-1.5 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1 pb-1 pl-[23px]">
          {offer.services.map((service) => (
            <div key={service.name} className="contents">
              <dt className="text-[11.5px] font-medium text-[var(--text-primary)]">{service.name}</dt>
              <dd className="min-w-0 break-all font-mono text-[11.5px] text-[var(--text-secondary)]">
                {service.cmd}
                {service.cwd && <span className="text-[var(--text-muted)]"> in {service.cwd}/</span>}
                {service.port !== null && <span className="text-[var(--text-muted)]"> · port {service.port}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
