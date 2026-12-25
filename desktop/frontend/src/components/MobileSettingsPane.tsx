import { useCallback, useState } from "react";
import { PairingModal } from "./PairingModal";
import { RemoteNotice } from "./RemoteNotice";
import { ReachCard } from "./mobile/ReachCard";
import { PhonesSection } from "./mobile/PhonesSection";
import { MobileUnread } from "./mobile/MobileUnread";
import { asRemoteState, useMobileState, type RemoteStateShape } from "./mobile/useMobileState";
import { usePairingFlow } from "./mobile/usePairingFlow";
import { usePeerState } from "../peer/usePeerState";
import { useTailnetState } from "../hooks/useTailnetState";
import { builtInReachable } from "../tailnetStatus";
import {
  REMOTE_TONE_STYLE,
  commandFailure,
  mergeCommandState,
  remoteStatus,
  type RemoteAction,
  type RemoteFailure,
} from "../remoteStatus";
import { canReachAway } from "../mobile/reachStatus";
import { anyOverTailscale } from "../mobile/phoneStatus";
import { peerCommands } from "./settings/machineCommands";
import { useMachineWords } from "./settings/useMachineWords";
import { useSettingsTarget } from "./settings/settingsTarget";

export function MobileSettingsPane() {
  const words = useMachineWords();
  const { machine, commands } = useSettingsTarget();
  const { mobile } = commands;
  const local = machine.kind === "local";
  const { state, setState, loaded, unread, refresh } = useMobileState(mobile, local);
  const pairFlow = usePairingFlow();
  const [failure, setFailure] = useState<RemoteFailure | null>(null);
  const { state: peerState } = usePeerState();
  const tailnet = useTailnetState(commands.tailnet);
  // Pairing minted by a connected peer machine: the phone scans this Mac's
  // screen but connects straight to that machine.
  const hostFlow = usePairingFlow();
  const [host, setHost] = useState<{ slug: string; machine: string } | null>(null);
  const [hostFailure, setHostFailure] = useState<string | null>(null);

  const reportFailure = useCallback(
    async (action: RemoteAction, err: unknown) => {
      const fresh = await refresh();
      setFailure(commandFailure(action, err, fresh?.configError ?? null));
      return fresh;
    },
    [refresh],
  );

  const run = useCallback(
    async (
      action: RemoteAction,
      optimistic: Partial<RemoteStateShape>,
      command: () => Promise<unknown>,
    ) => {
      const before = state;
      setState((s) => ({ ...s, ...optimistic }));
      setFailure(null);
      try {
        const answer = asRemoteState(await command());
        setState((prev) => mergeCommandState(prev, answer));
      } catch (err) {
        if (await reportFailure(action, err)) return;
        // Nothing says what it holds now, so the switch goes back to what it did.
        const undone = Object.keys(optimistic).map((key) => [key, before[key as keyof RemoteStateShape]]);
        setState((s) => ({ ...s, ...Object.fromEntries(undone) }));
      }
    },
    [state, reportFailure, setState],
  );

  const apply = useCallback(
    (next: Partial<Pick<RemoteStateShape, "enabled" | "port" | "tailscale">>, action: RemoteAction) => {
      const merged = { ...state, ...next };
      return run(action, next, () => mobile.setConfig(merged.enabled, merged.port, merged.tailscale));
    },
    [state, run, mobile],
  );

  const { start: startFlow } = pairFlow;
  const startPairing = useCallback(async () => {
    setFailure(null);
    try {
      await startFlow(mobile);
      await refresh();
    } catch (err) {
      await reportFailure("pair", err);
    }
  }, [refresh, reportFailure, mobile, startFlow]);

  const { start: startHostFlow } = hostFlow;
  const startHostPairing = useCallback(
    async (slug: string, machine: string) => {
      setHost({ slug, machine });
      setHostFailure(null);
      try {
        await startHostFlow(peerCommands(slug).mobile);
      } catch (err) {
        setHostFailure(`Couldn't get a pairing code from ${machine} — ${String(err)}`);
      }
    },
    [startHostFlow],
  );

  // Tailscale is the way to reach this machine from anywhere: offer the app's
  // address when it runs here, else turn on the built-in one and sign in.
  const setUpAway = () => {
    if (state.tailscaleHost && !state.tailscale) void apply({ tailscale: true }, "tailscale");
    else void tailnet.signIn();
  };

  const status = remoteStatus(state);
  const problemTone = REMOTE_TONE_STYLE.problem;
  const deviceUsedTailscale = anyOverTailscale(state.devices);
  const awayReady = canReachAway({
    ...state,
    builtInRunning: builtInReachable(tailnet.state),
    deviceUsedTailscale,
  });

  if (!loaded || !(tailnet.loaded || tailnet.unread)) {
    return unread === null ? (
      <p role="status" className="mt-6 text-[12px] text-[var(--text-muted)]">
        Loading…
      </p>
    ) : (
      <MobileUnread error={unread} stale={false} onRetry={refresh} />
    );
  }
  const stale = unread !== null;

  return (
    <>
      {stale && <MobileUnread error={unread} stale onRetry={refresh} />}
      <div inert={stale} className={stale ? "opacity-50" : undefined}>
        <ReachCard
          reach={state}
          tailnet={tailnet}
          deviceUsedTailscale={deviceUsedTailscale}
          setupBelow={state.devices.length === 0}
          onEnabled={(v) => void apply({ enabled: v }, "server")}
          onUseApp={(v) => void apply({ tailscale: v }, "tailscale")}
          onPort={(port) => void apply({ port }, "server")}
          onKeepAwake={(v) => void run("keepAwake", { keepAwake: v }, () => mobile.setKeepAwake(v))}
          onOpenFromPhone={
            mobile.setOpenFromPhone && state.openFromPhone.supported
              ? (v) =>
                  void run(
                    "openFromPhone",
                    { openFromPhone: { ...state.openFromPhone, on: v } },
                    () => mobile.setOpenFromPhone!(v),
                  )
              : undefined
          }
        />

        {(failure?.slot === "server" || failure?.slot === "network") && (
          <RemoteNotice tone={problemTone}>{failure.message}</RemoteNotice>
        )}

        {state.configError && <RemoteNotice tone={problemTone}>{state.configError}</RemoteNotice>}

        {status.problem && (
          <RemoteNotice tone={REMOTE_TONE_STYLE[status.tone]}>
            <span className="font-medium" style={{ color: REMOTE_TONE_STYLE[status.tone].text }}>
              Remote control couldn&#39;t start.
            </span>{" "}
            {status.problem}
          </RemoteNotice>
        )}

        {state.enabled && state.identityRotated && state.devices.length > 0 && (
          <RemoteNotice tone={REMOTE_TONE_STYLE.starting}>
            <span className="font-medium" style={{ color: "var(--accent-amber-text)" }}>
              {words.ThisMachine}&#39;s security identity was reset.
            </span>{" "}
            Devices paired before the reset can&#39;t connect until they trust it again. On each one,
            open lpm Link, check it shows{" "}
            <span className="font-mono font-semibold text-[var(--text-primary)]">{state.identityCode}</span>, and
            tap The codes match — or pair it again below.
          </RemoteNotice>
        )}

        <div className="mt-8">
          <PhonesSection
            devices={state.devices}
            peers={local ? peerState.peers : []}
            awayReady={awayReady}
            pairing={pairFlow.busy || hostFlow.busy}
            settingUpAway={tailnet.busy === "signIn"}
            onSetUpAway={setUpAway}
            onPairHere={() => void startPairing()}
            onPairPeer={(slug, name) => void startHostPairing(slug, name)}
            onRename={(id, name) => void run("rename", {}, () => mobile.renameDevice(id, name))}
            onRevoke={(id) => void run("revoke", {}, () => mobile.revokeDevice(id))}
          />
          {failure?.slot === "devices" && <RemoteNotice tone={problemTone}>{failure.message}</RemoteNotice>}
          {hostFailure && <RemoteNotice tone={problemTone}>{hostFailure}</RemoteNotice>}
        </div>
      </div>

      <PairingModal
        pairing={pairFlow.pairing}
        machine={local ? undefined : machine.name}
        outcome={pairFlow.outcome}
        busy={pairFlow.busy}
        onClose={pairFlow.close}
        onSetUpTailscale={() => {
          pairFlow.close();
          setUpAway();
        }}
        onNewCode={() => void startPairing()}
        onRename={(id, name) => void run("rename", {}, () => pairFlow.rename(id, name))}
      />
      <PairingModal
        pairing={hostFlow.pairing}
        machine={host?.machine}
        outcome={hostFlow.outcome}
        busy={hostFlow.busy}
        onClose={hostFlow.close}
        onNewCode={host ? () => void startHostPairing(host.slug, host.machine) : undefined}
        onRename={(id, name) =>
          void hostFlow.rename(id, name).catch((err) => setHostFailure(`Couldn't rename it — ${String(err)}`))
        }
      />
    </>
  );
}
