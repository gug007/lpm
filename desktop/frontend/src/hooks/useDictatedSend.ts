import { useEffect, useRef, type RefObject } from "react";
import { DICTATION_SEND } from "../dictation/insert";

// Sends the prompt in the field once a take stopped with Send has put its words there.
export function useDictatedSend(fieldRef: RefObject<HTMLElement | null>, send: () => void) {
  const latest = useRef(send);
  latest.current = send;
  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    const onSend = () => latest.current();
    field.addEventListener(DICTATION_SEND, onSend);
    return () => field.removeEventListener(DICTATION_SEND, onSend);
  }, [fieldRef]);
}
