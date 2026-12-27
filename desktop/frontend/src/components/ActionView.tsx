import { useMemo, type MouseEvent, type ReactElement } from "react";
import { ActionButton } from "./ActionButton";
import { SplitButton, type ActionSize } from "./SplitButton";
import { Tooltip } from "./ui/Tooltip";
import { Combo } from "./KeyCombo";
import type { ActionInfo } from "../types";
import { withEmoji } from "../withEmoji";
import { actionButtonStyle } from "../actionColors";
import { formatShortcut, parseShortcut } from "../shortcutParse";
import { COMPOSER_TOOLTIP_DELAY_MS } from "../composerText";
import { refreshLabelOnHover } from "../labelHover";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import { actionRunKey } from "../store/actionRunMarks";
import { useRunBehind, useRunOnScreen } from "../store/actionRuns";
import { forEachAction } from "../actionTree";
import { ActionRunMarkBadge } from "./ActionRunMarkBadge";
import { RunBehindHint } from "./RunBehindHint";
import { ActionPopupHover } from "../popup/ActionPopupHover";
import { appRunOf, runsOnClick } from "../popup/appTab";
import { ActionFace } from "./ActionFace";
import { RunAfterChip } from "./RunAfterChip";
import { useRunAfterWait } from "../store/runAfter";

const FLAT_BASE =
  "relative flex cursor-grab select-none items-center rounded-md border text-[11px] font-medium transition-all duration-100 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40";
const FLAT_HEADER_TONE =
  "border-[var(--border)] bg-[var(--action-tint,var(--bg-secondary))] text-[var(--text-secondary)] hover:bg-[var(--action-tint-strong,var(--terminal-header-active))] hover:text-[var(--text-primary)]";
const FLAT_FOOTER_TONE =
  "border-[var(--composer-border)] bg-[var(--action-tint,var(--composer-surface))] text-[var(--composer-fg-secondary)] hover:bg-[var(--action-tint-strong,var(--composer-hover-bg))] hover:text-[var(--composer-fg)]";
const FLAT_ZONE_FIT = "h-full w-full justify-center whitespace-nowrap";

const FLAT_SIZE_CLASSES: Record<Exclude<ActionSize, "default">, string> = {
  compact: `${FLAT_BASE} py-1 ${FLAT_FOOTER_TONE}`,
  zone: `${FLAT_BASE} ${FLAT_ZONE_FIT} ${FLAT_HEADER_TONE}`,
  footerZone: `${FLAT_BASE} ${FLAT_ZONE_FIT} ${FLAT_FOOTER_TONE}`,
};

interface ActionViewProps {
  action: ActionInfo;
  size: ActionSize;
  onRun: (action: ActionInfo) => void;
  onContextMenu?: (e: MouseEvent, action: ActionInfo) => void;
  scope?: string;
}

export function ActionView({ action, size, onRun, onContextMenu, scope }: ActionViewProps) {
  const handleContextMenu = onContextMenu ? (e: MouseEvent) => onContextMenu(e, action) : undefined;
  const project = scope ?? GLOBAL_TERMINALS_KEY;
  // A button waiting to run opens its menu on a click, which says what it waits
  // for, rather than running a second time.
  const waiting = !!useRunAfterWait(project, action.name);
  const click = (e: MouseEvent) => {
    if (!waiting || !handleContextMenu) return onRun(action);
    if (e.detail > 0) return handleContextMenu(e);
    // From the keyboard there's no pointer to open it at: open it at the button.
    const r = e.currentTarget.getBoundingClientRect();
    handleContextMenu({ ...e, clientX: r.left, clientY: r.top, preventDefault: () => e.preventDefault() });
  };
  const runKey = actionRunKey(project, action.name);
  const runKeys = useMemo(() => {
    const keys: string[] = [];
    forEachAction([action], (a) => keys.push(actionRunKey(project, a.name)));
    return keys;
  }, [project, action]);
  const behind = useRunBehind(runKeys);
  // Only while its own card is up: the rest stay usable during a run.
  const disabled = useRunOnScreen(runKey);
  const handleHover = () => refreshLabelOnHover(project, action);
  const zoneFit = size === "zone" || size === "footerZone";
  const parsedShortcut =
    runsOnClick(action) && action.shortcut ? parseShortcut(action.shortcut) : null;
  const shortcutLabel = parsedShortcut ? formatShortcut(parsedShortcut) : null;
  const triggerClassName = zoneFit ? "flex h-full w-full" : "inline-flex";
  // An action with a popup shows its card on hover in place of a tooltip, with
  // the shortcut beside the card's title. While it runs behind its button, the
  // hover says so instead.
  const withHover = (button: ReactElement, tip?: ReactElement) => {
    if (action.popup && !behind) {
      return (
        <ActionPopupHover
          project={project}
          action={action}
          popup={action.popup}
          triggerClassName={triggerClassName}
          extra={shortcutLabel ? <Combo label={shortcutLabel} /> : undefined}
          onOpenTab={disabled ? undefined : () => onRun(appRunOf(action))}
        >
          {button}
        </ActionPopupHover>
      );
    }
    return (
      <Tooltip
        content={behind ? <RunBehindHint run={behind.run} item={behind.key !== runKey} /> : tip}
        disabled={!behind && !tip}
        side="top"
        flip={!!behind}
        delay={behind ? 200 : COMPOSER_TOOLTIP_DELAY_MS}
        triggerClassName={triggerClassName}
      >
        {button}
      </Tooltip>
    );
  };

  if (action.children?.length) {
    return withHover(
      <SplitButton
        action={action}
        runKeys={runKeys}
        onRunAction={onRun}
        onContextMenu={handleContextMenu}
        onHover={handleHover}
        size={size}
        scope={scope}
      />,
    );
  }
  const displayLabel = withEmoji(action.emoji, action.label);
  const face = (
    <ActionFace
      action={action}
      padding={size === "default" ? "px-3.5" : "px-2.5"}
      after={<RunAfterChip project={project} action={action.name} />}
    />
  );
  const title = shortcutLabel ? `${displayLabel}  ·  ${shortcutLabel}` : displayLabel;
  if (size !== "default") {
    return withHover(
      <button
        onClick={click}
        onContextMenu={handleContextMenu}
        onMouseEnter={handleHover}
        disabled={disabled}
        title={action.popup || behind ? undefined : title}
        style={actionButtonStyle(action.color)}
        data-action-run={runKey}
        className={FLAT_SIZE_CLASSES[size]}
      >
        {face}
        <ActionRunMarkBadge runKeys={runKeys} />
      </button>,
    );
  }
  return withHover(
    <ActionButton
      onClick={click}
      onContextMenu={handleContextMenu}
      onMouseEnter={handleHover}
      disabled={disabled}
      variant="secondary"
      label={face}
      color={action.color}
      runKey={runKey}
    />,
    shortcutLabel ? (
      <span className="flex items-center gap-2">
        {face}
        <Combo label={shortcutLabel} />
      </span>
    ) : undefined,
  );
}
