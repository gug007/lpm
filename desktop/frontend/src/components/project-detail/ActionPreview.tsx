import { useState } from "react";
import { useDismissOnEscape } from "../../hooks/useDismissOnEscape";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { ActionPreviewBar } from "./ActionPreviewBar";
import { ActionPreviewPanel, type ActionPreviewProps } from "./ActionPreviewPanel";

/** The form's preview: beside the form where there is room for both, else one
 *  line under it that opens the full picture over the form. */
export function ActionPreview(props: ActionPreviewProps) {
  const beside = useMediaQuery("(min-width: 1024px)");
  const [open, setOpen] = useState(false);
  useDismissOnEscape(open && !beside, () => setOpen(false));
  if (beside) return <ActionPreviewPanel {...props} />;
  return (
    <>
      {open && <ActionPreviewPanel {...props} overForm />}
      <ActionPreviewBar {...props} open={open} onToggle={() => setOpen((v) => !v)} />
    </>
  );
}
