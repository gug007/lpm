import { toast } from "./notifications/toast";
import { useAppStore } from "./store/app";

/** Says that something left a project's config, with Undo to put it back. */
export function deletedNotice(name: string, restore: () => Promise<void>): void {
  const undo = async () => {
    try {
      await restore();
    } catch (err) {
      toast.error(`Couldn't put ${name} back`, { description: err instanceof Error ? err.message : String(err) });
    }
    await useAppStore.getState().refreshProjects();
  };
  toast.success(`${name} deleted`, { action: { label: "Undo", onClick: () => void undo() } });
}
