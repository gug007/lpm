import { useState } from "react";
import { hasPrimaryMod } from "../../keyEvents";
import {
  chosenFields,
  CODE_CHOICES,
  ruleChoices,
  SELF_CHOICE,
  shareChoices,
} from "../../signInChoices";
import type { LoginInput, SiteRow } from "../../sites";
import type { SignInCode, SignInRule, SignInShare } from "../../signin";
import { BTN_PRIMARY, BTN_QUIET } from "../ui/buttons";
import { FIELD_CLASS } from "../ui/fields";
import { Modal } from "../ui/Modal";
import { SignInChoiceList, type SignInChoice } from "../SignInChoiceList";
import { SignInProjectPicker } from "../SignInProjectPicker";
import { peerRawName } from "../../peer/markers";

const FIELD = `${FIELD_CLASS} px-2.5 py-1.5`;
const LABEL =
  "flex flex-col gap-1 text-[11px] font-medium text-[var(--text-secondary)]";

// Adding a login by hand, or changing one this project saved. A password or
// key left empty on a saved login stays as it was.
export function LoginDialog({
  project,
  editing,
  site: startSite,
  projects,
  touchId,
  shareable = true,
  onSave,
  onClose,
}: {
  project: string;
  editing: SiteRow | null;
  site: string;
  projects: string[];
  touchId: boolean;
  /** False for a paired server's project: its logins are its own, and filled
   * on a computer nobody can sign in on by hand. */
  shareable?: boolean;
  onSave: (login: LoginInput) => Promise<boolean>;
  onClose: () => void;
}) {
  const everyone = editing?.sharedWith.includes("*") ?? false;
  const [site, setSite] = useState(editing?.site ?? startSite);
  const [username, setUsername] = useState(editing?.username ?? "");
  const [password, setPassword] = useState("");
  const [share, setShare] = useState<SignInShare>(
    !editing || editing.belongs === "own" ? "only" : everyone ? "all" : "pick",
  );
  const [picked, setPicked] = useState<string[]>(
    everyone ? [] : (editing?.sharedWith ?? []),
  );
  const [rule, setRule] = useState<SignInRule>(editing?.rule ?? "ask");
  const [code, setCode] = useState<SignInCode>(editing?.code ?? "none");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);

  const fills = rule !== "self";
  const hadKey = editing?.code === "key";
  const ready =
    !busy &&
    site.trim().length > 0 &&
    username.trim().length > 0 &&
    (!fills || password.length > 0 || (!!editing && editing.rule !== "self")) &&
    (share !== "pick" || picked.length > 0) &&
    (!fills || code !== "key" || hadKey || key.trim().length > 0);

  const save = async () => {
    if (!ready) return;
    setBusy(true);
    const saved = await onSave({
      site: site.trim(),
      username: username.trim(),
      password: fills ? password : "",
      ...chosenFields({ share, picked, code, key, rule }),
    });
    if (saved) onClose();
    else setBusy(false);
  };

  const shares = shareChoices(peerRawName(project));
  const rules: SignInChoice<SignInRule>[] = [
    ...ruleChoices(touchId),
    ...(shareable ? [SELF_CHOICE] : []),
  ];

  return (
    <Modal
      open
      onClose={onClose}
      contentClassName="flex max-h-[calc(100vh-6rem)] w-[440px] flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-xl"
    >
      <form
        className="flex min-h-0 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && hasPrimaryMod(e)) {
            e.preventDefault();
            void save();
          }
        }}
      >
        <div className="shrink-0 px-5 pb-3 pt-5">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            {editing
              ? `Change the login for ${editing.site}`
              : "Add a login for agents"}
          </h3>
          <p className="mt-1 text-[12px] leading-snug text-[var(--text-muted)]">
            Agents never see it: lpm types it into the site for them.
          </p>
        </div>
        <div className="flex min-h-0 flex-col gap-3.5 overflow-y-auto px-5 pb-4">
          <label className={LABEL}>
            Site
            <input
              autoFocus={!editing}
              className={FIELD}
              value={site}
              onChange={(e) => setSite(e.target.value)}
              placeholder="console.acme.dev"
              spellCheck={false}
              autoCapitalize="off"
              disabled={busy}
            />
          </label>
          <label className={LABEL}>
            Username or email
            <input
              className={FIELD}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              disabled={busy}
            />
          </label>
          {fills && (
            <label className={LABEL}>
              Password
              <input
                type="password"
                className={FIELD}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  editing && editing.rule !== "self"
                    ? "Saved password kept · type a new one to replace it"
                    : ""
                }
                autoComplete="new-password"
                disabled={busy}
              />
            </label>
          )}
          {shareable && (
            <SignInChoiceList
              name="login-share"
              legend="Which projects"
              value={share}
              choices={shares}
              onChange={setShare}
              disabled={busy}
              details={{
                pick: (
                  <SignInProjectPicker
                    projects={projects}
                    picked={picked}
                    onChange={setPicked}
                    disabled={busy}
                  />
                ),
              }}
            />
          )}
          <SignInChoiceList
            name="login-rule"
            legend="When an agent needs it"
            value={rule}
            choices={rules}
            onChange={setRule}
            disabled={busy}
          />
          {fills && (
            <SignInChoiceList
              name="login-code"
              legend="Two-factor code"
              value={code}
              choices={CODE_CHOICES}
              onChange={setCode}
              disabled={busy}
              details={{
                key: (
                  <input
                    aria-label="Authenticator setup key"
                    className={`${FIELD_CLASS} px-2 py-1 font-mono text-[12px]`}
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    placeholder={
                      hadKey
                        ? "Saved key kept · paste a new one to replace it"
                        : "Setup key or otpauth:// link"
                    }
                    spellCheck={false}
                    autoComplete="off"
                    disabled={busy}
                  />
                ),
              }}
            />
          )}
        </div>
        <div className="flex shrink-0 justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
          <button type="button" className={BTN_QUIET} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={BTN_PRIMARY} disabled={!ready}>
            {busy ? "Saving…" : editing ? "Save changes" : "Save login"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
