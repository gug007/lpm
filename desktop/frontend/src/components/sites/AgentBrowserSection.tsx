import { useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { AgentBrowserAct } from "../../../bridge/commands";
import { peerSlugOf } from "../../peer/markers";
import { copiesWord, plural } from "../../projectArchive";
import type {
  AgentBrowserAction,
  AgentBrowserInfo,
  AgentBrowserMode,
} from "../../sites";
import { toast } from "../../notifications/toast";
import { BTN_SECONDARY_SM } from "../ui/buttons";
import { CARD_CLASS } from "../ui/fields";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { StatusChip, type StatusTone } from "../ui/StatusChip";
import { BrowserModeOption } from "./BrowserModeOption";
import { ChromeExtensionSteps } from "./ChromeExtensionSteps";
import { SitesSectionTitle } from "./SitesSectionTitle";

// What the browser is doing, as a chip, and what that means beside it.
function runningLine(info: AgentBrowserInfo): {
  tone: StatusTone;
  state: string;
  detail: string;
} {
  if (info.mode === "my-chrome") {
    if (!info.myChrome?.connected)
      return {
        tone: "attention",
        state: "Not connected",
        detail: "The lpm extension isn't connected to Chrome",
      };
    return {
      tone: "success",
      state: "Connected",
      detail: `${info.myChrome.browser || "Chrome"} · agents get their own window`,
    };
  }
  if (!info.running)
    return {
      tone: "neutral",
      state: "Closed",
      detail: "Opens when an agent needs it, signed in as before",
    };
  const agents = `${plural(info.connected ?? 0, "agent")} connected`;
  if (info.keptOpen)
    return {
      tone: "success",
      state: "Open",
      detail: `${agents} · stays until you close it`,
    };
  return {
    tone: "success",
    state: "Running",
    detail: `${agents} · closes after 10 idle minutes, sign-ins stay`,
  };
}

// What closing the browser does to the agents on it now.
function inUseLine(info: AgentBrowserInfo): string {
  const agents = info.running ? (info.connected ?? 0) : 0;
  if (!agents) return "";
  return agents === 1
    ? "1 agent is using it. Its pages close in the middle of what it's doing."
    : `${agents} agents are using it. Their pages close in the middle of what they're doing.`;
}

// Which browser the project's agents use, and what it's doing now.
export function AgentBrowserSection({
  project,
  name,
  family,
  info,
  onServer = false,
  setUpChrome = false,
  onSettingUp,
  onChanged,
}: {
  project: string;
  /** The project, as the sidebar names it. */
  name: string;
  family: string[];
  info: AgentBrowserInfo;
  /** A paired server's project, whose browser can't be the person's own Chrome. */
  onServer?: boolean;
  /** Show how to add the extension, though the project isn't on My Chrome yet. */
  setUpChrome?: boolean;
  onSettingUp?: () => void;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<"stop" | "clear" | null>(null);
  const [extension, setExtension] = useState("");
  const [settingUp, setSettingUp] = useState(false);
  const mode = info.mode ?? "lpm";
  const line = runningLine(info);
  const inUse = inUseLine(info);
  if (asking === "stop" && !info.running) setAsking(null);
  if (extension && info.myChrome?.connected) setExtension("");
  const showsSteps = !!extension && (mode === "my-chrome" || settingUp);

  const act = async (action: AgentBrowserAction, next?: AgentBrowserMode) => {
    setBusy(true);
    try {
      const reply = await AgentBrowserAct(project, action, next);
      if (action === "extension") setExtension(reply.myChrome?.extension ?? "");
      if (action === "clear") toast.success(`Cleared ${name}'s agent browser`);
    } catch (err) {
      toast.error("The agent browser didn't do that", {
        description: String(err),
      });
    } finally {
      setBusy(false);
      onChanged();
    }
  };

  useEffect(() => {
    if (!setUpChrome) return;
    setSettingUp(true);
    onSettingUp?.();
    void act("extension");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setUpChrome]);

  return (
    <section className="flex flex-col gap-3">
      <SitesSectionTitle title="Which browser agents use" />
      {!info.ok && (
        <p className="text-[12px] text-[var(--accent-red)]">{info.error}</p>
      )}
      <div className="flex flex-wrap gap-2.5">
        <BrowserModeOption
          title="lpm agent browser"
          badge="Recommended"
          picked={mode === "lpm"}
          disabled={busy}
          onPick={() => void act("use", "lpm")}
        >
          <span className="text-[12px] leading-snug text-[var(--text-muted)]">
            Chrome with its own profile, just for {name}'s agents. Your everyday
            Chrome stays private.
          </span>
        </BrowserModeOption>
        {!onServer && (
          <BrowserModeOption
            title="My Chrome"
            picked={mode === "my-chrome"}
            disabled={busy}
            onPick={() => void act("use", "my-chrome")}
          >
            <span className="text-[12px] leading-snug text-[var(--text-muted)]">
              Agents use your real Chrome, signed in as you, in a window of
              their own, through the lpm extension.
            </span>
            {mode === "my-chrome" && (
              <span className="mt-1 flex gap-1.5 text-[11.5px] leading-snug text-[var(--accent-amber)]">
                <TriangleAlert size={13} className="mt-px shrink-0" />
                Agents can act on every account in that profile and read any
                password Chrome fills in. Pick a profile just for work.
              </span>
            )}
          </BrowserModeOption>
        )}
      </div>
      <div
        className={`${CARD_CLASS} flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5`}
      >
        <div className="flex min-w-0 flex-[1_1_16rem] flex-col gap-0.5">
          <span className="text-[12px] text-[var(--text-secondary)]">
            {mode === "lpm"
              ? `Profile: ${name}${family.length ? ` · shared with ${copiesWord(family.length)}` : ""}`
              : "Your own Chrome profile"}
          </span>
          <span className="flex min-w-0 items-start gap-1.5 text-[12px] leading-[18px] text-[var(--text-muted)]">
            <StatusChip tone={line.tone} dot>
              {line.state}
            </StatusChip>
            <span className="min-w-0">{line.detail}</span>
          </span>
        </div>
        {mode === "lpm" ? (
          <>
            {!info.noScreen && (
              <button
                type="button"
                className={BTN_SECONDARY_SM}
                disabled={busy}
                onClick={() => void act("open")}
              >
                Open browser
              </button>
            )}
            {info.running && (
              <button
                type="button"
                className={BTN_SECONDARY_SM}
                disabled={busy}
                onClick={() => (inUse ? setAsking("stop") : void act("stop"))}
              >
                Close
              </button>
            )}
            <button
              type="button"
              className={BTN_SECONDARY_SM}
              disabled={busy}
              onClick={() => setAsking("clear")}
            >
              Clear browser data
            </button>
          </>
        ) : (
          !info.myChrome?.connected && (
            <button
              type="button"
              className={BTN_SECONDARY_SM}
              disabled={busy}
              onClick={() => void act("extension")}
            >
              Set up the extension
            </button>
          )
        )}
      </div>
      {showsSteps && (
        <ChromeExtensionSteps
          folder={extension}
          elsewhere={!!peerSlugOf(project)}
        />
      )}
      <ConfirmDialog
        open={asking === "stop"}
        title={`Close ${name}'s agent browser?`}
        body={[inUse, "Sign-ins stay for next time."].filter(Boolean).join(" ")}
        confirmLabel="Close browser"
        variant="destructive"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          setAsking(null);
          void act("stop");
        }}
      />
      <ConfirmDialog
        open={asking === "clear"}
        title={`Clear ${name}'s agent browser?`}
        body={[
          inUse,
          `lpm closes it and deletes its profile, so ${name}'s agents are signed out of every site and start fresh. Saved logins stay.`,
        ]
          .filter(Boolean)
          .join(" ")}
        confirmLabel="Clear browser data"
        variant="destructive"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          setAsking(null);
          void act("clear");
        }}
      />
    </section>
  );
}
