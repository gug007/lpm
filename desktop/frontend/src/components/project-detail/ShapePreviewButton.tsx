import type { CSSProperties, ReactNode } from "react";
import { ChevronDownIcon } from "../icons";
import { SHAPE_PREVIEW_BUTTON_CLASS, type Shape } from "./actionShape";

interface ShapePreviewButtonProps {
  shape: Shape;
  label: ReactNode;
  // The action's own color, where the preview shows it.
  style?: CSSProperties;
}

export function ShapePreviewButton({ shape, label, style }: ShapePreviewButtonProps) {
  if (shape === "button") {
    return (
      <span
        style={style}
        className={`inline-flex whitespace-nowrap rounded-lg border bg-[var(--action-tint,var(--bg-primary))] px-3.5 py-1.5 text-xs font-medium ${SHAPE_PREVIEW_BUTTON_CLASS}`}
      >
        {label}
      </span>
    );
  }

  if (shape === "split") {
    return (
      <span
        style={style}
        className={`inline-flex items-stretch rounded-lg border bg-[var(--action-tint,var(--bg-primary))] text-xs font-medium ${SHAPE_PREVIEW_BUTTON_CLASS}`}
      >
        <span className="whitespace-nowrap rounded-l-lg px-3.5 py-1.5">
          {label}
        </span>
        <span className="flex items-center rounded-r-lg border-l border-[var(--action-border,var(--border))] px-1.5">
          <ChevronDownIcon />
        </span>
      </span>
    );
  }

  return (
    <span
      style={style}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg border bg-[var(--action-tint,var(--bg-primary))] px-3.5 py-1.5 text-xs font-medium ${SHAPE_PREVIEW_BUTTON_CLASS}`}
    >
      {label}
      <ChevronDownIcon />
    </span>
  );
}
