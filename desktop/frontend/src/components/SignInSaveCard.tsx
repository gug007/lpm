import { useState } from "react";
import {
  Folders,
  KeyRound,
  ShieldCheck,
  Smartphone,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import {
  THIS_COMPUTER,
  type SignInCode,
  type SignInOffer,
  type SignInRule,
  type SignInSave,
  type SignInShare,
} from "../signin";
import { hasPrimaryMod } from "../keyEvents";
import { useAppStore } from "../store/app";
import {
  chosenFields,
  CODE_CHOICES,
  droppedKeyText,
  ruleChoices,
  SELF_CHOICE,
  shareChoices,
  shareSummary,
  type SignInChoice,
} from "../signInChoices";
import { useCodeNow } from "../hooks/useCodeNow";
import { BTN_PRIMARY, BTN_QUIET } from "./ui/buttons";
import { FIELD_CLASS } from "./ui/fields";
import { FLOATING_CARD, FLOATING_CARD_TILE } from "./ui/floatingCard";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { CodeNow } from "./CodeNow";
import { SetupKeyInput } from "./SetupKeyInput";
import { SignInProjectPicker } from "./SignInProjectPicker";
import { SignInSegmented } from "./SignInSegmented";
import { SignInSettingRow } from "./SignInSettingRow";
import { LoginWarning } from "./sites/LoginWarning";

type Row = "share" | "rule" | "code" | "login";

const AMBER = "text-[11.5px] text-[var(--accent-amber)]";

// "Save this login for agents": after the person signed in themselves, what
// they typed can be kept on this Mac for lpm to type in next time. Who may use
// it, when lpm asks first and the code start on safe defaults, each summed up
// in a row that opens its choice in place.
export function SignInSaveCard({
  offer,
  onSave,
  onDismiss,
}: {
  offer: SignInOffer;
  onSave: (save: SignInSave) => Promise<boolean>;
  onDismiss: () => void;
}) {
  const [username, setUsername] = useState(offer.username);
  const [share, setShare] = useState<SignInShare>(offer.share);
  const [picked, setPicked] = useState<string[]>(offer.sharedWith);
  const [code, setCode] = useState<SignInCode>(offer.code);
  const [key, setKey] = useState("");
  const [rule, setRule] = useState<SignInRule>(offer.rule);
  const [open, setOpen] = useState<Row | null>(
    offer.username.trim() ? null : "login",
  );
  const [busy, setBusy] = useState(false);
  const projects = useAppStore((s) => s.projects);
  const nameOf = (project: string) => displayNameForProjectName(project, projects);
  const name = nameOf(offer.project);

  const fills = rule !== "self";
  const { made, problem: keyProblem } = useCodeNow(
    fills && code === "key" && open === "code" ? key : "",
  );
  const needsKey = fills && code === "key" && !offer.hasKey && !key.trim();
  // Under another username the saved login, and its key, stay as they are.
  const dropsKey =
    offer.hasKey &&
    username.trim() === offer.username.trim() &&
    (!fills || code !== "key");
  const ready =
    !busy &&
    username.trim().length > 0 &&
    (share !== "pick" || picked.length > 0) &&
    !needsKey;

  const save = async () => {
    if (!ready) return;
    setBusy(true);
    const saved = await onSave({
      username: username.trim(),
      ...chosenFields({ share, picked, code, key, rule }),
    });
    if (!saved) setBusy(false);
  };

  const shares = shareChoices(name);
  const rules: SignInChoice<SignInRule>[] = [
    ...ruleChoices(offer.touchId),
    SELF_CHOICE,
  ];
  const label = <T extends string>(choices: SignInChoice<T>[], value: T) =>
    choices.find((c) => c.value === value)?.label ?? "";
  const row = (name: Row) => ({
    open: open === name,
    onToggle: () => setOpen(open === name ? null : name),
    disabled: busy,
  });

  return (
    <section
      aria-labelledby="signin-save-title"
      className={`${FLOATING_CARD} max-h-[calc(100vh-7rem)]`}
      onKeyDown={(e) => {
        if (e.key === "Enter" && hasPrimaryMod(e)) {
          e.preventDefault();
          void save();
        }
      }}
    >
      <div className="flex shrink-0 items-start gap-2.5">
        <span className={FLOATING_CARD_TILE}>
          <KeyRound size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <h2
            id="signin-save-title"
            className="text-sm font-semibold text-[var(--text-primary)]"
          >
            {offer.update
              ? "Update the saved login for agents"
              : "Save this login for agents"}
          </h2>
          <p className="truncate text-[11px] text-[var(--text-muted)]">
            {`${name} · you signed in to ${offer.site}`}
          </p>
          <p className="mt-1 text-[12px] leading-snug text-[var(--text-secondary)]">
            {offer.asked
              ? `lpm fills it only on this exact address, and uses it when an agent asks for ${offer.asked}.`
              : "lpm fills it only on this exact address."}
          </p>
        </div>
      </div>

      <div className="-mx-1 min-h-0 overflow-y-auto px-1">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-primary)]">
          <SignInSettingRow
            icon={<Folders size={14} />}
            label="Which projects"
            value={
              <>
                {shareSummary(share, name, picked.map(nameOf))}
                {share === "pick" && picked.length === 0 && (
                  <span className={AMBER}>{" · pick at least one"}</span>
                )}
              </>
            }
            {...row("share")}
          >
            <SignInSegmented
              hideLegend
              legend="Which projects"
              value={share}
              choices={shares}
              onChange={setShare}
              disabled={busy}
              detail={
                share === "pick" && (
                  <SignInProjectPicker
                    projects={offer.projects}
                    nameOf={nameOf}
                    picked={picked}
                    onChange={setPicked}
                    disabled={busy}
                  />
                )
              }
            />
          </SignInSettingRow>

          <SignInSettingRow
            icon={<ShieldCheck size={14} />}
            label="When an agent needs it"
            value={
              <>
                {label(rules, rule)}
                {offer.sensitive && rule === "touchId" && (
                  <span className={AMBER}>
                    {" · suggested: it reaches email or money"}
                  </span>
                )}
                {offer.sensitive && rule === "always" && (
                  <span className={`mt-1 flex items-start gap-1.5 leading-snug ${AMBER}`}>
                    <TriangleAlert size={12} className="mt-0.5 shrink-0" />
                    This account can reach your email, money or other accounts.
                    Agents could sign in to it with no one watching.
                  </span>
                )}
                {dropsKey && !fills && (
                  <LoginWarning>{droppedKeyText(false)}</LoginWarning>
                )}
              </>
            }
            {...row("rule")}
          >
            <SignInSegmented
              hideLegend
              legend="When an agent needs it"
              value={rule}
              choices={rules}
              onChange={setRule}
              disabled={busy}
            />
          </SignInSettingRow>

          {fills && (
            <SignInSettingRow
              icon={<Smartphone size={14} />}
              label="Two-factor code"
              value={
                <>
                  {label(CODE_CHOICES, code)}
                  {code === "key" && offer.hasKey && !key.trim() && (
                    <span className="text-[11.5px] text-[var(--text-muted)]">
                      {" · saved key kept"}
                    </span>
                  )}
                  {needsKey && (
                    <span className={AMBER}>{" · paste its setup key"}</span>
                  )}
                  {dropsKey && (
                    <LoginWarning>{droppedKeyText(true)}</LoginWarning>
                  )}
                </>
              }
              {...row("code")}
            >
              <SignInSegmented
                hideLegend
                legend="Two-factor code"
                value={code}
                choices={CODE_CHOICES}
                onChange={setCode}
                disabled={busy}
                hint={code === "key" && made ? <CodeNow made={made} /> : undefined}
                detail={
                  code === "key" && (
                    <SetupKeyInput
                      value={key}
                      onChange={setKey}
                      placeholder={
                        offer.hasKey
                          ? "Saved key kept · paste a new one to replace it"
                          : "Setup key or otpauth:// link"
                      }
                      problem={keyProblem}
                      className="px-2 py-1"
                    />
                  )
                }
              />
            </SignInSettingRow>
          )}

          <SignInSettingRow
            icon={<UserRound size={14} />}
            label="Username and password"
            value={
              <span className="flex min-w-0 items-baseline gap-1.5">
                <span className="truncate">
                  {username.trim() || (
                    <span className={AMBER}>Type the username</span>
                  )}
                </span>
                <span className="shrink-0 text-[var(--text-muted)]">·</span>
                <span className="shrink-0 tracking-widest text-[var(--text-muted)]">
                  ••••••
                </span>
              </span>
            }
            {...row("login")}
          >
            <div className="flex flex-col gap-1.5">
              <input
                aria-label="Username"
                value={username}
                disabled={busy}
                spellCheck={false}
                autoComplete="off"
                onChange={(e) => setUsername(e.target.value)}
                className={`${FIELD_CLASS} px-2 py-1`}
              />
              <p className="text-[11.5px] text-[var(--text-muted)]">
                The password is the one you just signed in with.
              </p>
            </div>
          </SignInSettingRow>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <span className="min-w-0 flex-[1_1_200px] text-[11px] text-[var(--text-muted)]">
          {`Kept encrypted on ${THIS_COMPUTER}. Agents never see the password.`}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={onDismiss}
          className={BTN_QUIET}
        >
          Not now
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => void save()}
          className={BTN_PRIMARY}
        >
          {offer.update ? "Update login" : "Save login"}
        </button>
      </div>
    </section>
  );
}
