import { useState } from "react";
import { AIButton } from "./AIButton";
import { AICLIMenu } from "./AICLIMenu";
import { ChevronDownIcon } from "../icons";
import { useOutsideClick } from "../../hooks/useOutsideClick";
import type { ReactNode } from "react";
import type { AICLI } from "../../types";

interface AIPickerButtonProps {
  onGenerate: () => void;
  // When given, the button turns into a stop control while generating; without
  // it the button stays disabled for the duration of the run.
  onCancel?: () => void;
  generating: boolean;
  disabled?: boolean;
  title?: string;
  label: string;
  generatingLabel?: string;
  aiCLIs: Record<string, boolean>;
  selectedCLI: AICLI;
  selectedModel: string;
  selectedEffort?: string;
  selectedFast?: boolean;
  onSelect: (cli: AICLI, model: string) => void;
  onSelectEffort?: (cli: AICLI, effort: string) => void;
  onSelectFast?: (cli: AICLI, fast: boolean) => void;
  menuPlacement?: "up" | "down";
  // The top of the menu while Claude writes, handed a way to close the menu:
  // the Claude account to run on.
  accountMenu?: (close: () => void) => ReactNode;
}

export function AIPickerButton({
  onGenerate,
  onCancel,
  generating,
  disabled,
  title,
  label,
  generatingLabel = "Generating...",
  aiCLIs,
  selectedCLI,
  selectedModel,
  selectedEffort,
  selectedFast,
  onSelect,
  onSelectEffort,
  onSelectFast,
  menuPlacement = "up",
  accountMenu,
}: AIPickerButtonProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const ref = useOutsideClick<HTMLDivElement>(() => setMenuOpen(false), menuOpen);

  return (
    <div ref={ref} className="relative">
      <AIButton
        onClick={onGenerate}
        onCancel={onCancel}
        disabled={disabled}
        loading={generating}
        title={title}
        trailing={
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            title="Select AI CLI and model"
          >
            <ChevronDownIcon />
          </button>
        }
      >
        {generating ? generatingLabel : label}
      </AIButton>
      {menuOpen && (
        <AICLIMenu
          aiCLIs={aiCLIs}
          selectedCLI={selectedCLI}
          selectedModel={selectedModel}
          selectedEffort={selectedEffort}
          selectedFast={selectedFast}
          placement={menuPlacement}
          top={accountMenu?.(() => setMenuOpen(false))}
          onSelect={(cli, model) => {
            setMenuOpen(false);
            onSelect(cli, model);
          }}
          onSelectEffort={onSelectEffort ? (cli, effort) => {
            setMenuOpen(false);
            onSelectEffort(cli, effort);
          } : undefined}
          onSelectFast={onSelectFast}
        />
      )}
    </div>
  );
}
