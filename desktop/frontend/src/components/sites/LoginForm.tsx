import { useEffect, useRef, useState } from "react";
import { LoginCheck } from "../../../bridge/commands";
import { hasPrimaryMod } from "../../keyEvents";
import {
  chosenFields,
  CODE_CHOICES,
  droppedKeyText,
  ruleChoices,
  SELF_CHOICE,
  shareChoices,
  type SignInChoice,
} from "../../signInChoices";
import {
  replacedLogin,
  type LoginInput,
  type LoginProblems,
  type SiteRow,
} from "../../sites";
import type { SignInCode, SignInRule, SignInShare } from "../../signin";
import { useCodeNow } from "../../hooks/useCodeNow";
import { useVaultLogin } from "../../hooks/useVaultLogin";
import { BTN_PRIMARY, BTN_QUIET } from "../ui/buttons";
import { FIELD_CLASS, FIELD_WRONG } from "../ui/fields";
import { CodeNow } from "../CodeNow";
import { SetupKeyInput } from "../SetupKeyInput";
import { SignInSegmented } from "../SignInSegmented";
import { SignInProjectPicker } from "../SignInProjectPicker";
import { FieldProblem } from "./FieldProblem";
import { LoginWarning } from "./LoginWarning";
import { PasswordField } from "./PasswordField";

const FIELD = `${FIELD_CLASS} px-2.5 py-1.5`;
const LABEL =
  "flex min-w-0 flex-col gap-1 text-[11px] font-medium text-[var(--text-secondary)]";

// The fields of a login being added, or of one this project saved. A password
// or key left empty on a saved login stays as it was. Every choice is a row of
// segments, so the whole dialog fits without scrolling.
export function LoginForm({
  project,
  nameOf,
  editing,
  site: startSite,
  password: startPassword,
  changingPassword,
  rows,
  projects,
  touchId,
  onePassword,
  shareable = true,
  onSave,
  onChangePassword,
  onClose,
}: {
  project: string;
  /** A project as the sidebar names it. */
  nameOf: (project: string) => string;
  editing: SiteRow | null;
  site: string;
  /** What was typed for it before its saved login was opened instead. */
  password: string;
  changingPassword: boolean;
  rows: SiteRow[];
  projects: string[];
  touchId: boolean;
  /** A login can be picked from 1Password. */
  onePassword: boolean;
  /** False for a paired server's project: its logins are its own, and filled
   * on a computer nobody can sign in on by hand. */
  shareable?: boolean;
  onSave: (login: LoginInput) => Promise<boolean>;
  /** Open the saved login instead, changing nothing but its password. */
  onChangePassword: (row: SiteRow, password: string) => void;
  onClose: () => void;
}) {
  const everyone = editing?.sharedWith.includes("*") ?? false;
  const [site, setSite] = useState(editing?.site ?? startSite);
  const [username, setUsername] = useState(editing?.username ?? "");
  const [password, setPassword] = useState(startPassword);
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
  const [problems, setProblems] = useState<LoginProblems>({});
  const [refused, setRefused] = useState<LoginProblems>({});
  const siteField = useRef<HTMLInputElement>(null);
  const keyField = useRef<HTMLInputElement>(null);

  const vault = useVaultLogin(project, editing, (has) => {
    setUsername((typed) => (typed.trim() ? typed : has.username));
    if (has.code) setCode((chosen) => (chosen === "none" ? "key" : chosen));
  });

  const fills = rule !== "self";
  // Codes from a 1Password item go with it.
  const hadKey = editing?.code === "key" && (!editing.item || !!vault.title);
  const hasKey = hadKey || vault.makesCode;
  const keepsPassword = !!editing && editing.rule !== "self" && !editing.item;
  const dropsKey =
    editing?.code === "key" && !editing.item && (!fills || code !== "key");
  const { made, problem: keyProblem } = useCodeNow(
    fills && code === "key" ? key : "",
  );
  const match = replacedLogin(rows, site, username);
  const replaced = match?.loginId === editing?.loginId ? undefined : match;
  const ready =
    !busy &&
    site.trim().length > 0 &&
    username.trim().length > 0 &&
    !vault.empty &&
    (!fills || !!vault.title || password.length > 0 || keepsPassword) &&
    (share !== "pick" || picked.length > 0) &&
    (!fills || code !== "key" || hasKey || key.trim().length > 0);

  // After the render that enables the fields again, so the wrong one can take it.
  useEffect(() => {
    if (refused.site) siteField.current?.focus();
    else if (refused.key) keyField.current?.focus();
  }, [refused]);

  const save = async () => {
    if (!ready) return;
    setBusy(true);
    const login = {
      site: site.trim(),
      username: username.trim(),
      password: fills && !vault.title ? password : "",
      ...(fills && vault.item ? { item: vault.item } : {}),
      ...chosenFields({ share, picked, code, key, rule }),
    };
    const wrong = await LoginCheck(login.site, login.key).catch(
      (): LoginProblems => ({}),
    );
    if (wrong.site || wrong.key) {
      setProblems(wrong);
      setRefused(wrong);
      setBusy(false);
      return;
    }
    const saved = await onSave(login);
    if (saved) onClose();
    else setBusy(false);
  };

  const shares = shareChoices(nameOf(project));
  const rules: SignInChoice<SignInRule>[] = [
    ...ruleChoices(touchId),
    ...(shareable ? [SELF_CHOICE] : []),
  ];

  return (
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
      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pb-5">
        <div className="flex flex-col gap-1.5">
          <label className={LABEL}>
            Site
            <input
              ref={siteField}
              autoFocus={!editing}
              className={`${FIELD} ${problems.site ? FIELD_WRONG : ""}`}
              value={site}
              onChange={(e) => {
                setSite(e.target.value);
                setProblems((p) => ({ ...p, site: undefined }));
              }}
              placeholder="console.acme.dev"
              spellCheck={false}
              autoCapitalize="off"
              disabled={busy}
              aria-invalid={!!problems.site}
              aria-describedby={problems.site && "login-site-problem"}
            />
          </label>
          {problems.site && (
            <FieldProblem id="login-site-problem">{problems.site}</FieldProblem>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2.5">
            <label className={`${LABEL} ${fills ? "" : "col-span-2"}`}>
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
              <PasswordField
                value={password}
                onChange={setPassword}
                placeholder={keepsPassword ? "Kept · type to replace" : ""}
                disabled={busy}
                autoFocus={changingPassword}
                vault={{
                  project,
                  site,
                  available: onePassword,
                  item: vault.title,
                  onPick: vault.pick,
                  onClear: vault.clear,
                }}
              />
            )}
          </div>
          {fills && vault.problem && (
            <FieldProblem id="login-vault-problem">{vault.problem}</FieldProblem>
          )}
          {replaced && (
            <LoginWarning>
              {`${nameOf(project)} already keeps this login. Saving here replaces it, along with its ${
                replaced.code === "key"
                  ? "authenticator key and settings"
                  : "settings"
              }.`}
              {!editing && fills && !vault.title && replaced.rule !== "self" && (
                <>
                  {" "}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onChangePassword(replaced, password)}
                    className="rounded font-medium text-[var(--text-primary)] underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-muted)]"
                  >
                    Change only the password
                  </button>
                </>
              )}
            </LoginWarning>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <SignInSegmented
            legend="When an agent needs it"
            value={rule}
            choices={rules}
            onChange={setRule}
            disabled={busy}
          />
          {dropsKey && !fills && (
            <LoginWarning>{droppedKeyText(false)}</LoginWarning>
          )}
        </div>
        {fills && (
          <div className="flex flex-col gap-1.5">
            <SignInSegmented
              legend="Two-factor code"
              value={code}
              choices={CODE_CHOICES}
              onChange={setCode}
              disabled={busy}
              hint={code === "key" && made ? <CodeNow made={made} /> : undefined}
              detail={
                code === "key" && (
                  <SetupKeyInput
                    inputRef={keyField}
                    value={key}
                    onChange={(value) => {
                      setKey(value);
                      setProblems((p) => ({ ...p, key: undefined }));
                    }}
                    placeholder={
                      vault.title && hasKey
                        ? "Read from 1Password · paste one to use instead"
                        : hadKey
                          ? "Saved key kept · paste a new one to replace it"
                          : "Setup key or otpauth:// link"
                    }
                    problem={problems.key ?? keyProblem}
                  />
                )
              }
            />
            {dropsKey && (
              <LoginWarning>{droppedKeyText(true)}</LoginWarning>
            )}
          </div>
        )}
        {shareable && (
          <SignInSegmented
            legend="Projects that can use it"
            value={share}
            choices={shares}
            onChange={setShare}
            disabled={busy}
            detail={
              share === "pick" && (
                <SignInProjectPicker
                  projects={projects}
                  nameOf={nameOf}
                  picked={picked}
                  onChange={setPicked}
                  disabled={busy}
                />
              )
            }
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
  );
}
