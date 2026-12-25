import { sharingMachines } from "../claudeMachines";
import { MACHINE } from "../machineWords";
import { openClaudeAccountSettings } from "../store/claudeAccountPin";
import { useClaudePoolStore } from "../store/claudePool";
import { useMachineClaudeStore } from "../store/machineClaude";
import { ClaudePoolNotes } from "./ClaudePoolNotes";

const NOTHING_DISMISSED: Record<string, string> = {};

/** Sidebar notes from account switching, on this Mac and on each connected
 *  machine. */
export function ClaudePoolBanner({ collapsed = false }: { collapsed?: boolean }) {
  const pool = useClaudePoolStore((s) => s.pool);
  const dismissed = useClaudePoolStore((s) => s.dismissed);
  const accept = useClaudePoolStore((s) => s.accept);
  const dismiss = useClaudePoolStore((s) => s.dismiss);
  const hydrate = useClaudePoolStore((s) => s.hydrate);
  const machines = useMachineClaudeStore((s) => s.machines);
  const aliases = useMachineClaudeStore((s) => s.aliases);
  const dismissedOn = useMachineClaudeStore((s) => s.dismissed);
  const acceptOn = useMachineClaudeStore((s) => s.accept);
  const dismissOn = useMachineClaudeStore((s) => s.dismiss);
  const load = useMachineClaudeStore((s) => s.load);
  const sharing = sharingMachines(aliases, machines);

  return (
    <>
      {pool && (
        <ClaudePoolNotes
          pool={pool}
          dismissed={dismissed}
          // With other machines' accounts in play, this one's notes say whose they are.
          machine={sharing.length > 0 ? MACHINE.ThisMachine : undefined}
          seen={!collapsed}
          onAccept={accept}
          onDismiss={dismiss}
          onRefresh={() => void hydrate()}
          onOpenSettings={() => openClaudeAccountSettings()}
        />
      )}
      {sharing.map(({ slug, alias, claude }) =>
        claude.pool ? (
          <ClaudePoolNotes
            key={slug}
            pool={claude.pool}
            dismissed={dismissedOn[slug] ?? NOTHING_DISMISSED}
            machine={alias}
            accounts={claude.accounts}
            seen={!collapsed}
            onAccept={(views, to) => acceptOn(slug, views, to)}
            onDismiss={(views) => dismissOn(slug, views)}
            onRefresh={() => void load(slug).catch(() => {})}
            onOpenSettings={() => openClaudeAccountSettings(slug)}
          />
        ) : null,
      )}
    </>
  );
}
