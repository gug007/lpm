import { useState } from "react";
import { errorText } from "../../../errorText";
import { openRunTab } from "../../../jobRunTab";
import { toast } from "../../../notifications/toast";

/** Opens the tab `start` answers with, carrying a run's conversation on in a
 *  terminal. */
export function useOpenRunTab(start: () => Promise<unknown>) {
  const [opening, setOpening] = useState(false);

  const open = async () => {
    setOpening(true);
    try {
      openRunTab(await start());
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setOpening(false);
    }
  };

  return { opening, open: () => void open() };
}
