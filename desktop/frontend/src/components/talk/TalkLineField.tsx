import { isImeComposing } from "../../imeComposing";
import { TALK_TIME_FIELD } from "./talkStyles";

interface TalkLineFieldProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder: string;
  ariaLabel: string;
  className?: string;
}

// A one-line value in a row, open to changes until Approve; Return approves.
export function TalkLineField({ value, onChange, onSubmit, placeholder, ariaLabel, className = "" }: TalkLineFieldProps) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key !== "Enter" || isImeComposing(e)) return;
        e.preventDefault();
        onSubmit();
      }}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className={`${TALK_TIME_FIELD} w-full ${className}`}
    />
  );
}
