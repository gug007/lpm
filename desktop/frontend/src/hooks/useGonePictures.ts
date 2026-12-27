import { useEffect, useRef, type RefObject } from "react";
import { goneChips } from "../components/composerGonePictures";
import { toast } from "../notifications/toast";

interface GonePictures {
  editorRef: RefObject<HTMLElement | null>;
  promptId: () => string;
  remove: (chips: HTMLElement[]) => void;
}

// Runs a send, unless the prompt holds a picture that is gone: that is said
// once, with a way to send without it. Sent again as it is, it goes.
export function useGonePictures({ editorRef, promptId, remove }: GonePictures): (send: () => void) => void {
  const asked = useRef("");
  const toastId = useRef(`gone-pictures-${crypto.randomUUID()}`).current;
  useEffect(() => () => toast.dismiss(toastId), [toastId]);

  return (send) => {
    const editor = editorRef.current;
    const gone = editor ? goneChips(editor) : [];
    const prompt = promptId();
    const key = [prompt, ...gone.map((chip) => chip.dataset.img)].join(" ");
    if (gone.length === 0 || asked.current === key) {
      if (asked.current) toast.dismiss(toastId);
      asked.current = "";
      send();
      return;
    }
    asked.current = key;
    const one = gone.length === 1;
    toast.warning(one ? (gone[0].textContent ?? "") : `${gone.length} pictures are gone`, {
      id: toastId,
      description: `The agent can't see ${one ? "it" : "them"}. Paste ${one ? "it" : "them"} again, or send without ${one ? "it" : "them"}.`,
      action: {
        label: one ? "Send without it" : "Send without them",
        onClick: () => {
          asked.current = "";
          if (!editorRef.current || promptId() !== prompt) return;
          remove(goneChips(editorRef.current));
          send();
        },
      },
    });
  };
}
