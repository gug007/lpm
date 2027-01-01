import { useState } from "react";
import { Plus } from "lucide-react";
import {
  AgentBrowserAct,
  LoginAdd,
  LoginEdit,
  LoginRemove,
  SiteAskAgain,
  SiteRemove,
  SiteSignedIn,
  SiteSignIn,
  SiteSignOut,
} from "../../../bridge/commands";
import { MACHINE } from "../../machineWords";
import { siteAddress, siteOfAddress, type LoginInput, type SiteRow } from "../../sites";
import { toast } from "../../notifications/toast";
import { BTN_SECONDARY_SM } from "../ui/buttons";
import { CARD_CLASS } from "../ui/fields";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { ChromeImportDialog } from "./ChromeImportDialog";
import { LoginDialog } from "./LoginDialog";
import {
  SiteRowView,
  SITES_ROW,
  SITES_TABLE,
  SITES_WIDE_ONLY,
  type SiteRowState,
} from "./SiteRowView";
import { SitesSectionTitle } from "./SitesSectionTitle";

const HEAD = "text-[11px] font-medium text-[var(--text-muted)]";

// The sites a project's agents can sign in to, and signing in, out, adding,
// changing and removing logins by hand.
export function SitesList({
  project,
  nameOf,
  rows,
  projects,
  touchId,
  onePassword,
  myChrome,
  onServer = false,
  noScreen = false,
}: {
  project: string;
  /** A project as the sidebar names it. */
  nameOf: (project: string) => string;
  rows: SiteRow[];
  projects: string[];
  touchId: boolean;
  onePassword: boolean;
  myChrome: boolean;
  /** A paired server's project: nobody can sign in on it by hand, and its logins aren't shared. */
  onServer?: boolean;
  /** Its computer has no screen to show the browser on. */
  noScreen?: boolean;
}) {
  const name = nameOf(project);
  const [states, setStates] = useState<Record<string, SiteRowState>>({});
  const [menu, setMenu] = useState<{
    row: SiteRow;
    anchor: HTMLElement;
  } | null>(null);
  const [form, setForm] = useState<{
    editing: SiteRow | null;
    site: string;
  } | null>(null);
  const [removing, setRemoving] = useState<SiteRow | null>(null);
  const [importing, setImporting] = useState(false);

  const setState = (site: string, state: SiteRowState) =>
    setStates((cur) => ({ ...cur, [site]: state }));

  const signIn = async (row: SiteRow) => {
    setState(row.site, "busy");
    try {
      const { how, note } = await SiteSignIn(project, row.site);
      if (how === "done") {
        setState(row.site, "idle");
        toast.success(`${name}'s agents are signed in to ${row.site}`);
        return;
      }
      setState(row.site, "waiting");
      const next =
        how === "finish"
          ? `Finish signing in to ${row.site} in the browser (a code, or approving it on your phone), then press Done`
          : `Sign in to ${row.site} in the browser, then press Done`;
      if (note) toast.error(note, { description: next });
      else toast.info(next);
    } catch (err) {
      setState(row.site, "idle");
      toast.error(`Couldn't sign in to ${row.site}`, {
        description: String(err),
      });
    }
  };

  const done = (row: SiteRow, finished: boolean) => {
    setState(row.site, "idle");
    void SiteSignedIn(project, row.site, finished).catch(() => undefined);
  };

  const openSite = async (row: SiteRow) => {
    try {
      await AgentBrowserAct(project, "open", undefined, siteAddress(row));
    } catch (err) {
      toast.error(`Couldn't open ${row.site}`, { description: String(err) });
    }
  };

  const signOut = async (row: SiteRow) => {
    setState(row.site, "busy");
    try {
      await SiteSignOut(project, row.site);
    } catch (err) {
      toast.error(`Couldn't sign out of ${row.site}`, {
        description: String(err),
      });
    } finally {
      setState(row.site, "idle");
    }
  };

  const forget = async (row: SiteRow) => {
    const signsOut = row.status === "in" && !myChrome;
    if (signsOut) setState(row.site, "busy");
    try {
      await SiteRemove(project, row.site);
    } catch (err) {
      toast.error(`Couldn't remove ${row.site} from the list`, {
        description: String(err),
      });
    } finally {
      setState(row.site, "idle");
    }
  };

  const askAgain = async (row: SiteRow) => {
    try {
      await SiteAskAgain(project, row.site);
    } catch (err) {
      toast.error(`Couldn't let agents ask for ${row.site}`, { description: String(err) });
    }
  };

  const save = async (login: LoginInput, editing: SiteRow | null) => {
    try {
      if (editing) await LoginEdit(project, editing.loginId, login);
      else await LoginAdd(project, login);
      toast.success(`Saved the login for ${siteOfAddress(login.site)}`);
      return true;
    } catch (err) {
      toast.error("Couldn't save the login", { description: String(err) });
      return false;
    }
  };

  const remove = async (row: SiteRow) => {
    try {
      await LoginRemove(project, row.loginId);
    } catch (err) {
      toast.error("Couldn't remove the login", { description: String(err) });
    }
  };

  const openLabel = myChrome ? "Open in Chrome" : "Open in the agent browser";
  const everyone = (row: SiteRow) => row.sharedWith.includes("*");
  const removingOwner = removing ? nameOf(removing.owner) : "";

  return (
    <section className="flex flex-col gap-3">
      <SitesSectionTitle
        title={`Sites ${name}'s agents can sign in to`}
        caption={
          onServer
            ? `Kept on ${MACHINE.thisMachine}. When an agent asks, lpm sends the server that one login to type in, and nothing else.`
            : `Its own logins first, then shared ones. Other projects never see ${name}'s logins. While the agent browser is open, lpm checks each site every hour.`
        }
        actions={
          <>
            <button
              type="button"
              className={BTN_SECONDARY_SM}
              onClick={() => setImporting(true)}
            >
              Import from Chrome…
            </button>
            <button
              type="button"
              className={`${BTN_SECONDARY_SM} inline-flex items-center gap-1`}
              onClick={() => setForm({ editing: null, site: "" })}
            >
              <Plus size={13} />
              Add login
            </button>
          </>
        }
      />
      <div className="@container">
        <div
          role="table"
          className={`${CARD_CLASS} ${SITES_TABLE} overflow-hidden`}
        >
          <div role="row" className={`${SITES_ROW} px-3 py-2`}>
            <span role="columnheader" className={HEAD}>
              Site and account
            </span>
            <span role="columnheader" className={HEAD}>
              Login
              <span className="hidden @min-[820px]:inline"> belongs to</span>
            </span>
            <span role="columnheader" className={HEAD}>
              Status
            </span>
            <span role="columnheader" className={`${HEAD} ${SITES_WIDE_ONLY}`}>
              When an agent needs it
            </span>
            <span role="columnheader" className={`${HEAD} ${SITES_WIDE_ONLY}`}>
              Last used
            </span>
            <span role="columnheader" className="sr-only">
              Actions
            </span>
          </div>
          {rows.map((row) => (
            <SiteRowView
              key={`${row.loginId}:${row.site}`}
              row={row}
              project={project}
              nameOf={nameOf}
              state={states[row.site] ?? "idle"}
              myChrome={myChrome}
              onServer={onServer}
              openLabel={openLabel}
              onOpen={noScreen ? undefined : () => void openSite(row)}
              onSignIn={() => void signIn(row)}
              onSignOut={() => void signOut(row)}
              onDone={(finished) => done(row, finished)}
              onMenu={(anchor) => setMenu({ row, anchor })}
            />
          ))}
          {rows.length === 0 && (
            <p className="col-span-full border-t border-[var(--border)] px-3 py-6 text-center text-[12.5px] text-[var(--text-muted)]">
              No sites yet. When an agent runs lpm signin, or you add a login,
              the site shows up here.
            </p>
          )}
        </div>
      </div>
      {menu && (
        <ContextMenuShell
          anchor={menu.anchor}
          trigger={menu.anchor}
          align="end"
          minWidth={200}
          onClose={() => setMenu(null)}
        >
          {!noScreen && (
            <>
              <ContextMenuItem
                label={openLabel}
                onClick={() => (void openSite(menu.row), setMenu(null))}
              />
              <ContextMenuSeparator />
            </>
          )}
          {menu.row.never && (
            <ContextMenuItem
              label="Let agents ask again"
              onClick={() => (void askAgain(menu.row), setMenu(null))}
            />
          )}
          {menu.row.belongs === "none" && !menu.row.never && (
            <ContextMenuItem
              label="Save a login…"
              onClick={() => (
                setForm({ editing: null, site: menu.row.site }),
                setMenu(null)
              )}
            />
          )}
          {menu.row.belongs === "none" && !menu.row.never && (
            <ContextMenuItem
              destructive
              label="Remove from this list"
              onClick={() => (void forget(menu.row), setMenu(null))}
            />
          )}
          {menu.row.loginId && menu.row.mine && (
            <ContextMenuItem
              label="Change login…"
              onClick={() => (
                setForm({ editing: menu.row, site: "" }),
                setMenu(null)
              )}
            />
          )}
          {menu.row.loginId && (menu.row.mine || !everyone(menu.row)) && (
            <ContextMenuItem
              destructive
              label={menu.row.mine ? "Remove login" : "Stop using this login"}
              onClick={() => (setRemoving(menu.row), setMenu(null))}
            />
          )}
          {menu.row.loginId && !menu.row.mine && everyone(menu.row) && (
            <ContextMenuItem
              label={`Shared by ${nameOf(menu.row.owner)} with all projects`}
              disabled
              onClick={() => undefined}
            />
          )}
        </ContextMenuShell>
      )}
      {form && (
        <LoginDialog
          project={project}
          nameOf={nameOf}
          editing={form.editing}
          site={form.site}
          rows={rows}
          projects={projects}
          touchId={touchId}
          onePassword={onePassword}
          shareable={!onServer}
          onSave={save}
          onClose={() => setForm(null)}
        />
      )}
      {importing && (
        <ChromeImportDialog
          project={project}
          name={name}
          touchId={touchId}
          onClose={() => setImporting(false)}
        />
      )}
      <ConfirmDialog
        open={!!removing}
        title={
          removing?.mine
            ? `Remove the login for ${removing.site}?`
            : `Stop using ${removingOwner}'s login?`
        }
        body={
          removing?.mine
            ? `lpm forgets its password${removing.belongs === "shared" ? ", for every project it's shared with" : ""}. Agents already signed in stay signed in until the site signs them out.`
            : `${name}'s agents stop using it. ${removingOwner} keeps it.`
        }
        confirmLabel={removing?.mine ? "Remove" : "Stop using"}
        variant="destructive"
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) void remove(removing);
          setRemoving(null);
        }}
      />
    </section>
  );
}
