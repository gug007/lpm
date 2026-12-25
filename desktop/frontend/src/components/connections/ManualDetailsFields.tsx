import { useState, type KeyboardEvent } from "react";
import { isImeComposing } from "../../imeComposing";
import {
  DEFAULT_PORT,
  detailsProblem,
  portNumber,
  sortDetails,
  type ManualDetails,
} from "../../peer/manualDetails";
import { BTN_PRIMARY } from "../ui/buttons";
import { FIELD_CLASS } from "./fieldClass";
import { Row } from "./GroupedList";

const EMPTY: ManualDetails = { address: "", port: String(DEFAULT_PORT), code: "" };

// The address, port and code an invite holds, for one that couldn't make the
// trip. The other machine shows them as one line, so the line fits in any field.
export function ManualDetailsFields({
  busy,
  onEdit,
  onConnect,
}: {
  busy: boolean;
  onEdit: () => void;
  // Resolves false when the connection failed, which keeps the details here.
  onConnect: (address: string, port: number, code: string) => Promise<boolean>;
}) {
  const [details, setDetails] = useState(EMPTY);
  const [problem, setProblem] = useState<string | null>(null);

  const sorted = sortDetails(details);
  const canSubmit = !!sorted.address && !!sorted.code && !busy;

  const edit = (change: Partial<ManualDetails>) => {
    setDetails((cur) => ({ ...cur, ...change }));
    setProblem(null);
    onEdit();
  };
  const sort = () => setDetails(sortDetails);

  const submit = async () => {
    if (!canSubmit) return;
    setDetails(sorted);
    const wrong = detailsProblem(sorted);
    setProblem(wrong);
    if (wrong) return;
    if (await onConnect(sorted.address, portNumber(sorted), sorted.code)) setDetails(EMPTY);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || isImeComposing(e)) return;
    e.preventDefault();
    void submit();
  };

  return (
    <>
      <Row>
        <input
          value={details.address}
          onChange={(e) => edit({ address: e.target.value })}
          onBlur={sort}
          onKeyDown={onKeyDown}
          readOnly={busy}
          placeholder="Address"
          aria-label="Address"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          className={`${FIELD_CLASS} min-w-0 flex-1`}
        />
        <input
          value={details.port}
          onChange={(e) => edit({ port: e.target.value })}
          onKeyDown={onKeyDown}
          readOnly={busy}
          placeholder="Port"
          aria-label="Port"
          inputMode="numeric"
          className={`${FIELD_CLASS} w-20 shrink-0 tabular-nums`}
        />
      </Row>
      <div>
        <Row>
          <input
            value={details.code}
            onChange={(e) => edit({ code: e.target.value })}
            onBlur={sort}
            onKeyDown={onKeyDown}
            readOnly={busy}
            placeholder="Pairing code"
            aria-label="Pairing code"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className={`${FIELD_CLASS} min-w-0 flex-1 font-mono tracking-widest`}
          />
          <button
            type="button"
            onClick={() => void submit()}
            disabled={!canSubmit}
            className={`shrink-0 ${BTN_PRIMARY}`}
          >
            Connect
          </button>
        </Row>
        {problem && (
          <p role="alert" className="-mt-1 px-4 pb-3 text-[11px] text-[var(--accent-red-text)]">
            {problem}
          </p>
        )}
      </div>
    </>
  );
}
