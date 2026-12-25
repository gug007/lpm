import { useEffect, useId } from "react";
import { toast } from "../notifications/toast";
import type { ToastId } from "../notifications/types";

/** The id for a toast whose button acts on this field: it goes when the field does. */
export function useFieldToast(): ToastId {
  const id = useId();
  useEffect(() => () => void toast.dismiss(id), [id]);
  return id;
}
