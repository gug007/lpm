import { useEffect, useRef, type RefObject } from "react";

/** Whether the component is still on screen, for what finishes after it's gone. */
export function useMounted(): RefObject<boolean> {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return mounted;
}
