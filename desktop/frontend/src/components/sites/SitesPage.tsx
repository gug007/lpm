import { useEffect, useState } from "react";
import { Globe } from "lucide-react";
import { SitesCheck } from "../../../bridge/commands";
import { EventsOn } from "../../../bridge/runtime";
import { MACHINE } from "../../machineWords";
import { SITES_EVENT, siteProjectKey } from "../../sites";
import { useSettingsBack } from "../../hooks/useSettingsBack";
import { useSitesPage } from "../../hooks/useSitesPage";
import { useAppStore } from "../../store/app";
import { useChromeSetup } from "../../store/chromeSetup";
import { displayNameForProjectName } from "../ProjectNameDisplay";
import { ProjectSubpage } from "../project-detail/ProjectSubpage";
import { BetaBadge } from "../ui/BetaBadge";
import type { PageBack } from "../ui/PageHeader";
import { BTN_SECONDARY_SM } from "../ui/buttons";
import { AgentBrowserSection } from "./AgentBrowserSection";
import { SitesActivity } from "./SitesActivity";
import { SitesList } from "./SitesList";
import { StopEverythingBox } from "./StopEverythingBox";

// A project's Browser & sign-ins: the browser its agents use, the sites they
// can sign in to, what happened lately, and a way to stop it all.
export function SitesPage({
  projectName,
  visible = true,
  back,
}: {
  projectName: string;
  /** False while its project is kept open behind another. */
  visible?: boolean;
  back: PageBack;
}) {
  const leadsBack = useSettingsBack("projects", visible, back);
  const { data, error, refresh } = useSitesPage(projectName, visible);
  const owner = data?.browser.project ?? projectName;
  const projects = useAppStore((s) => s.projects);
  const nameOf = (name: string) =>
    displayNameForProjectName(siteProjectKey(name, projectName), projects);
  const machine = data?.machine ?? "";
  const setUpChrome = useChromeSetup((s) => s.project === projectName);
  const setUpDone = useChromeSetup((s) => s.done);
  const canCheck =
    !machine &&
    data?.browser.mode === "lpm" &&
    !!data.browser.running &&
    data.sites.some((s) => s.url);
  const [checking, setChecking] = useState(false);

  useEffect(
    () =>
      checking ? EventsOn(SITES_EVENT, () => setChecking(false)) : undefined,
    [checking],
  );

  return (
    <ProjectSubpage
      back={leadsBack}
      title="Browser & sign-ins"
      icon={Globe}
      badge={<BetaBadge />}
      description={
        machine
          ? `Agents on ${machine} sign in without ever seeing a password. ${machine} has no screen, so ${MACHINE.thisMachine} keeps its logins and sends one over when an agent needs it.`
          : "Agents sign in to websites without ever seeing a password: lpm types it for them."
      }
      actions={
        canCheck ? (
          <button
            type="button"
            className={BTN_SECONDARY_SM}
            disabled={checking}
            onClick={() => {
              setChecking(true);
              void SitesCheck(projectName);
            }}
          >
            {checking ? "Checking…" : "Check sites now"}
          </button>
        ) : undefined
      }
    >
      {error && (
        <p className="mb-4 text-[12px] text-[var(--accent-red)]">{error}</p>
      )}
      {data && (
        <div className="flex flex-col gap-8">
          <AgentBrowserSection
            project={owner}
            name={nameOf(owner)}
            family={data.family}
            info={data.browser}
            onServer={!!machine}
            setUpChrome={setUpChrome}
            onSettingUp={setUpDone}
            onChanged={() => void refresh()}
          />
          <SitesList
            project={owner}
            nameOf={nameOf}
            rows={data.sites}
            projects={data.projects}
            touchId={data.touchId}
            onePassword={data.onePassword}
            myChrome={data.browser.mode === "my-chrome"}
            onServer={!!machine}
            noScreen={data.browser.noScreen}
          />
          <SitesActivity name={nameOf(owner)} activity={data.activity} />
          <StopEverythingBox />
        </div>
      )}
    </ProjectSubpage>
  );
}
