import { useState } from "react";
import type { KeySaved } from "../generate";
import { useConfirmFlashFor } from "../hooks/useConfirmFlash";
import { toast } from "../notifications/toast";
import type { KeyOutcome } from "./KeyNote";
import { BTN_SECONDARY } from "./ui/buttons";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { ConfirmNote } from "./ui/ConfirmNote";

// A key that is stored but never read back: a field to type one in, then
// Replace or Remove, which asks first, once one is saved. `saved` is null while still unknown. Its
// provider is asked about a key before it's saved: a refused one stays in the
// field, and `onNote` has why, which its row shows as a KeyNote.
export function OpenAIKeyField({
  saved,
  onSave,
  onClear,
  removal,
  note,
  onNote,
  autoFocus = false,
  placeholder = "sk-…",
  who = "OpenAI",
}: {
  saved: boolean | null;
  /** Null from a connected computer whose lpm saves without asking. */
  onSave: (key: string) => Promise<KeySaved | null>;
  onClear: () => Promise<unknown>;
  /** What stops working without the key, asked before it's removed. */
  removal: string;
  note: KeyOutcome | null;
  onNote: (note: KeyOutcome | null) => void;
  autoFocus?: boolean;
  placeholder?: string;
  /** Whose key it is. */
  who?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [checking, setChecking] = useState(false);
  const [asking, setAsking] = useState(false);
  const [flashed, flash] = useConfirmFlashFor<"Saved" | "Removed">();

  const save = async () => {
    const key = value.trim();
    if (!key || checking) return;
    setChecking(true);
    onNote(null);
    try {
      const kept = await onSave(key);
      if (kept?.checked === false) onNote({ refused: false, text: `Saved, but not checked: ${who} didn't answer.` });
      setValue("");
      setEditing(false);
      flash("Saved");
    } catch (err) {
      onNote({ refused: true, text: String(err) });
    } finally {
      setChecking(false);
    }
  };
  const remove = async () => {
    setAsking(false);
    onNote(null);
    try {
      await onClear();
      flash("Removed");
    } catch (err) {
      toast.error("Couldn't remove the key", { description: String(err) });
    }
  };

  if (flashed) return <ConfirmNote>{flashed}</ConfirmNote>;
  if (editing || saved === false) {
    return (
      <div className="flex items-center gap-2">
        <input
          type="password"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            onNote(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") void save();
          }}
          readOnly={checking}
          placeholder={placeholder}
          aria-label={`${who} API key`}
          aria-invalid={note?.refused || undefined}
          autoFocus={autoFocus}
          autoComplete="off"
          spellCheck={false}
          className={`w-56 rounded-md border bg-[var(--bg-primary)] px-2 py-1 text-sm ${note?.refused ? "border-[var(--accent-red)]" : "border-[var(--border)]"}`}
        />
        <button type="button" onClick={() => void save()} disabled={!value.trim() || checking} className={BTN_SECONDARY}>
          {checking ? "Checking…" : "Save"}
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => setEditing(true)} className={BTN_SECONDARY}>
        Replace
      </button>
      <button type="button" onClick={() => setAsking(true)} className={BTN_SECONDARY}>
        Remove
      </button>
      <ConfirmDialog
        open={asking}
        title={`Remove the ${who} key?`}
        body={removal}
        confirmLabel="Remove key"
        variant="destructive"
        zIndexClassName="z-[100]"
        onCancel={() => setAsking(false)}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
