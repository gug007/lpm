import { useDiskSummary } from "../../hooks/useDiskSummary";
import { GLOBAL_COLUMN, GLOBAL_SCROLL, GlobalPageHeader } from "../GlobalPageHeader";
import { DiskActions } from "./DiskActions";
import { DiskBody } from "./DiskBody";

export function DiskView() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <GlobalPageHeader title="Disk space" description={useDiskSummary()} actions={<DiskActions />} />
      <div className={`mt-5 pb-6 ${GLOBAL_SCROLL}`}>
        <div className={GLOBAL_COLUMN}>
          <DiskBody />
        </div>
      </div>
    </div>
  );
}
