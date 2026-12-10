import { familyTitle, type SpeechModel } from "../../speech";
import { AnchoredSelect } from "../ui/AnchoredSelect";
import { SpeechModelOption } from "./SpeechModelOption";
import { SpeechPriceSwitch } from "./SpeechPriceSwitch";

// A provider's speech models, grouped by the API (and key) each uses, with
// what a minute (or an hour, switched over the list) costs beside each.
export function SpeechModelPicker({
  models,
  value,
  onChange,
}: {
  models: SpeechModel[];
  value: SpeechModel;
  onChange: (model: SpeechModel) => void;
}) {
  return (
    <AnchoredSelect
      value={value}
      options={models}
      onChange={onChange}
      label={(m) => m.label}
      ariaLabel="Speech model"
      group={familyTitle}
      header={<SpeechPriceSwitch />}
      fit
      panelWidth={320}
      triggerClassName="w-56"
      renderOption={(m) => <SpeechModelOption model={m} />}
      renderValue={(m) => (
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
          <span className="truncate">{m.label}</span>
          {m.retires && (
            <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-amber)]" />
          )}
        </span>
      )}
    />
  );
}
