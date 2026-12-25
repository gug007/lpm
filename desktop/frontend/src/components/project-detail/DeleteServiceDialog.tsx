import { listPhrase } from "../../cronDescribe";
import { liveServices } from "../../serviceExit";
import { profilesWithout } from "../../serviceRemoval";
import type { ProjectInfo, ServiceInfo } from "../../types";
import { ConfirmDialog } from "../ui/ConfirmDialog";

interface DeleteServiceDialogProps {
  project: ProjectInfo;
  // The service to delete; null keeps the dialog closed.
  service: ServiceInfo | null;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

const profilesPhrase = (names: string[]) => `The ${listPhrase(names)} ${names.length === 1 ? "profile" : "profiles"}`;

export function DeleteServiceDialog({ project, service, deleting, onCancel, onConfirm }: DeleteServiceDialogProps) {
  const running = !!service && liveServices(project).some((s) => s.name === service.name);
  const { shortened, emptied } = profilesWithout(project.profiles, service?.name ?? "");
  const name = <span className="font-medium text-[var(--text-primary)]">{service?.name}</span>;
  return (
    <ConfirmDialog
      open={service !== null}
      title={running ? "Stop and delete service?" : "Delete service?"}
      body={
        <>
          {running ? (
            <>{name} is running. This stops it and removes it from this project's config.</>
          ) : (
            <>Remove {name} from this project's config.</>
          )}
          {shortened.length > 0 && ` ${profilesPhrase(shortened)} will start without it.`}
          {emptied.length > 0 && ` ${profilesPhrase(emptied)} will have no services left.`}
        </>
      }
      confirmLabel={running ? "Stop and delete" : "Delete"}
      variant="destructive"
      disabled={deleting}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
