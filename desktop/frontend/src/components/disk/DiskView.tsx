import { useState } from "react";
import { useDiskSummary } from "../../hooks/useDiskSummary";
import { backToSettings } from "../../settingsVisit";
import { useSettingsReturn } from "../../store/settingsReturn";
import { GLOBAL_COLUMN, GLOBAL_SCROLL, GlobalPageHeader } from "../GlobalPageHeader";
import { DiskActions } from "./DiskActions";
import { DiskBody } from "./DiskBody";

export function DiskView() {
  const [past, setPast] = useState(false);
  const isFromSettings = useSettingsReturn((s) => s.visiting === "disk");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <GlobalPageHeader
        title="Disk space"
        description={useDiskSummary()}
        back={isFromSettings ? { label: "Settings", onClick: backToSettings } : undefined}
        actions={<DiskActions past={past} />}
      />
      <div className={`mt-5 pb-6 ${GLOBAL_SCROLL}`}>
        <div className={GLOBAL_COLUMN}>
          <DiskBody onPast={setPast} />
        </div>
      </div>
    </div>
  );
}
