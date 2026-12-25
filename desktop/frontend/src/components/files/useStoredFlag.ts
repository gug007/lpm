import { useCallback, useState } from "react";

export function useStoredFlag(key: string, fallback: boolean) {
  const [on, setOn] = useState(() => {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : stored === "1";
  });
  const set = useCallback(
    (next: boolean) => {
      localStorage.setItem(key, next ? "1" : "0");
      setOn(next);
    },
    [key],
  );
  return [on, set] as const;
}
