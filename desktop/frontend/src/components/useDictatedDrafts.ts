import { useEffect, useRef, type RefObject } from "react";
import { DICTATION_DELIVERED } from "../dictation/insert";

// The composer drafts a transcript went into, so a prompt sent from one is
// marked as dictated. Taking a draft forgets it.
export function useDictatedDrafts(editorRef: RefObject<HTMLElement | null>, draftId: RefObject<string>) {
  const dictated = useRef(new Set<string>());
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const onDictated = () => dictated.current.add(draftId.current);
    editor.addEventListener(DICTATION_DELIVERED, onDictated);
    return () => editor.removeEventListener(DICTATION_DELIVERED, onDictated);
  }, [editorRef, draftId]);
  return (id: string) => dictated.current.delete(id);
}
