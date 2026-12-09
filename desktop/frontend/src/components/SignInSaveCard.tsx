import { useState } from "react";
import { KeyRound, TriangleAlert } from "lucide-react";
import {
  THIS_COMPUTER,
  type SignInCode,
  type SignInOffer,
  type SignInRule,
  type SignInSave,
  type SignInShare,
} from "../signin";
import { hasPrimaryMod } from "../keyEvents";
import {
  chosenFields,
  CODE_CHOICES,
  ruleChoices,
  SELF_CHOICE,
  shareChoices,
} from "../signInChoices";
import { BTN_PRIMARY, BTN_QUIET } from "./ui/buttons";
import { FIELD_CLASS } from "./ui/fields";
import { FLOATING_CARD, FLOATING_CARD_TILE } from "./ui/floatingCard";
import { SignInChoiceList, type SignInChoice } from "./SignInChoiceList";
import { SignInProjectPicker } from "./SignInProjectPicker";

const ROW = "grid grid-cols-[72px_1fr] items-baseline gap-x-3 gap-y-0.5";
const LABEL = "text-[11px] font-medium text-[var(--text-secondary)]";

// "Save this login for agents": after the person signed in themselves, what
// they typed can be kept on this Mac for lpm to type in next time, with who
// may use it and when lpm asks first. In a short window only the choices
// scroll, so Save stays in sight.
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
  const [busy, setBusy] = useState(false);

  const fills = rule !== "self";
  const ready =
    !busy &&
    username.trim().length > 0 &&
    (share !== "pick" || picked.length > 0) &&
    (!fills || code !== "key" || offer.hasKey || key.trim().length > 0);

  const save = async () => {
    if (!ready) return;
    setBusy(true);
    const saved = await onSave({
      username: username.trim(),
      ...chosenFields({ share, picked, code, key, rule }),
    });
    if (!saved) setBusy(false);
  };

  const shares = shareChoices(offer.project);
  const rules: SignInChoice<SignInRule>[] = [
    ...ruleChoices(offer.touchId, offer.sensitive),
    SELF_CHOICE,
  ];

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
      <div className="flex shrink-0 items-center gap-2.5">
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
            {`${offer.project} · you signed in to ${offer.site}`}
          </p>
        </div>
      </div>

      <div className="-mx-1 flex min-h-0 flex-col gap-3 overflow-y-auto px-1 pb-1">
        <div className="flex shrink-0 flex-col gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] px-3 py-2.5">
          <div className={ROW}>
            <span className={LABEL}>Website</span>
            <span className="truncate text-[13px] text-[var(--text-primary)]">
              {offer.site}
            </span>
            <span />
            <span className="text-[11px] text-[var(--text-muted)]">
              {offer.asked
                ? `lpm fills it only on this exact address, and uses it when an agent asks for ${offer.asked}.`
                : "lpm fills it only on this exact address."}
            </span>
          </div>
          <label className={ROW}>
            <span className={LABEL}>Username</span>
            <input
              value={username}
              disabled={busy}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => setUsername(e.target.value)}
              className={`${FIELD_CLASS} px-2 py-1`}
            />
          </label>
          <div className={ROW}>
            <span className={LABEL}>Password</span>
            <span className="text-[13px] tracking-widest text-[var(--text-primary)]">
              ••••••••
            </span>
            <span />
            <span className="text-[11px] text-[var(--text-muted)]">
              Taken from your sign-in just now
            </span>
          </div>
        </div>

        <SignInChoiceList
          name="share"
          legend="Which projects"
          value={share}
          choices={shares}
          onChange={setShare}
          disabled={busy}
          details={{
            pick: (
              <SignInProjectPicker
                projects={offer.projects}
                picked={picked}
                onChange={setPicked}
                disabled={busy}
              />
            ),
          }}
        />

        <SignInChoiceList
          name="rule"
          legend="When an agent needs it"
          value={rule}
          choices={rules}
          onChange={setRule}
          disabled={busy}
        />
        {rule === "always" && offer.sensitive && (
          <p className="flex items-start gap-1.5 text-[11px] leading-snug text-[var(--accent-amber)]">
            <TriangleAlert size={12} className="mt-px shrink-0" />
            This account can reach your email, money or other accounts. Agents
            could sign in to it with no one watching.
          </p>
        )}

        {fills && (
          <SignInChoiceList
            name="code"
            legend="Two-factor code"
            value={code}
            choices={CODE_CHOICES}
            onChange={setCode}
            disabled={busy}
            details={{
              key: (
                <input
                  aria-label="Authenticator setup key"
                  value={key}
                  disabled={busy}
                  spellCheck={false}
                  autoComplete="off"
                  onChange={(e) => setKey(e.target.value)}
                  placeholder={
                    offer.hasKey
                      ? "Saved key kept · paste a new one to replace it"
                      : "Setup key or otpauth:// link"
                  }
                  className={`${FIELD_CLASS} px-2 py-1 font-mono text-[12px]`}
                />
              ),
            }}
          />
        )}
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
