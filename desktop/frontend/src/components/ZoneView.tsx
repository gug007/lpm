import type { MouseEvent } from "react";
import type { ZoneLayerView } from "../actionsLayoutModel";
import type { ActionInfo, ZoneDisplay, ZoneInfo } from "../types";
import { useLayerSwipe } from "../hooks/useLayerSwipe";
import { openLayerOfListKey, useOpenLayer } from "../store/zoneLayers";
import { setZoneCollapsed } from "../zoneActions";
import { zoneListKey } from "../zoneLayers";
import { useActionsActiveId, useActionsDragOrigin, useActionsOverGroup, useExtractGroup } from "./ActionsDnd";
import { ActionsGroup } from "./ActionsGroup";
import { ActionsSortableItem } from "./ActionsSortableItem";
import { ActionView } from "./ActionView";
import { CollapsedZone } from "./CollapsedZone";
import { Remeasure } from "./Remeasure";
import { ZoneCollapseButton } from "./ZoneCollapseButton";
import { ZoneDots } from "./ZoneDots";
import { ZoneEmptyHint } from "./ZoneEmptyHint";
import { ZoneExtractPlaceholder } from "./ZoneExtractPlaceholder";
import { ZoneFrame } from "./ZoneFrame";
import { ZoneLayerPager } from "./ZoneLayerPager";
import { ZoneLayerRemeasure } from "./ZoneLayerRemeasure";
import { holdsButtonsDuringDrag, zoneFrameState, zoneOwnsDrag } from "./zoneFrameState";
import { ZONE_GRID_CLASS, zoneButtonSize, zoneEndSlot, zoneGridStyle } from "./zoneGeometry";
import { groupDropId, isZoneItemId, nestId, zoneDotsId, zoneGroup } from "./actionsDndLayout";

interface ZoneViewProps {
  zone: ZoneInfo;
  display: ZoneDisplay;
  layers: ZoneLayerView[];
  projectName: string;
  onRun: (action: ActionInfo) => void;
  onActionContextMenu?: (e: MouseEvent, action: ActionInfo) => void;
  onZoneContextMenu?: (e: MouseEvent, zone: ZoneInfo) => void;
}

export function ZoneView({
  zone,
  display,
  layers,
  projectName,
  onRun,
  onActionContextMenu,
  onZoneContextMenu,
}: ZoneViewProps) {
  const openKey = zoneListKey(zone.name, useOpenLayer(projectName, zone));
  const openIndex = Math.max(
    0,
    layers.findIndex((layer) => layer.key === openKey),
  );
  const open = layers[openIndex];
  const pager = layers.length > 1;
  const group = zoneGroup(open.key);
  const activeId = useActionsActiveId();
  const buttonDrag = activeId !== null && !isZoneItemId(activeId);
  const extractGroup = useExtractGroup();
  // A dragged-out menu item has no over group; it's over the zone it would join.
  const overGroup = useActionsOverGroup() ?? extractGroup;
  const origin = useActionsDragOrigin();
  const ownsDrag = zoneOwnsDrag(zone.name, layers, activeId, origin);
  const { state, holdsButtons } = zoneFrameState({ ids: open.ids, activeId, overGroup, group, origin });
  const extracting = extractGroup === group;
  const showLayer = (key: string) => openLayerOfListKey(projectName, key);
  const layerAt = (dir: 1 | -1) => layers[openIndex + dir];
  const swipe = useLayerSwipe(
    (dir) => {
      const next = layerAt(dir);
      if (next) showLayer(next.key);
    },
    (dir) => layerAt(dir) !== undefined,
  );
  const handleContextMenu = (e: MouseEvent<HTMLDivElement>) => {
    // Skip what an action's menu already took: a right-click on a split
    // button's border or its portaled dropdown bubbles here outside any button.
    // The layer dots and name, and a folded zone's own button, are the zone's,
    // so they open its menu.
    const target = e.target as HTMLElement;
    const actionButton = target.closest("button") && !target.closest("[data-zone-dots], [data-collapsed-zone]");
    if (!onZoneContextMenu || e.defaultPrevented || actionButton) return;
    e.preventDefault();
    onZoneContextMenu(e, zone);
  };
  const actionView = (action: ActionInfo) => (
    <ActionView
      action={action}
      size={zoneButtonSize(display)}
      onRun={onRun}
      onContextMenu={onActionContextMenu}
      scope={projectName}
    />
  );
  const staticGrid = (layer: ZoneLayerView) => (
    <div className={ZONE_GRID_CLASS} style={zoneGridStyle(zone.rows, true)}>
      {layer.actions.map((action) => (
        <div key={action.name} className="h-full min-w-0">
          {actionView(action)}
        </div>
      ))}
    </div>
  );
  const openList = (gridHoldsButtons: boolean) => (
    <ActionsGroup
      group={group}
      ids={open.ids}
      placeholder={<ZoneExtractPlaceholder slot={zoneEndSlot(open.ids.length, zone.rows)} />}
      // As wide as its own columns, so a new column's line sits after them
      // even on a layer narrower than the widest one.
      className={`${ZONE_GRID_CLASS} relative w-fit`}
      style={zoneGridStyle(zone.rows, gridHoldsButtons)}
    >
      {open.actions.map((action) => (
        <ActionsSortableItem key={action.name} id={action.name} className="h-full min-w-0">
          {actionView(action)}
        </ActionsSortableItem>
      ))}
    </ActionsGroup>
  );
  const frame = (
    <ZoneFrame
      label={zone.label}
      rows={zone.rows}
      display={display}
      state={state}
      onContextMenu={handleContextMenu}
      onWheel={pager ? swipe : undefined}
    >
      {pager ? (
        <ZoneLayerPager
          layers={layers}
          openKey={open.key}
          renderPage={(layer, isOpen) =>
            isOpen
              ? openList(layers.some((view) => holdsButtonsDuringDrag(view.ids, activeId, origin, zoneGroup(view.key))))
              : staticGrid(layer)
          }
        />
      ) : (
        openList(holdsButtons)
      )}
      {open.ids.length === 0 && !extracting && <ZoneEmptyHint display={display} />}
      {pager && (
        <ZoneDots
          zone={zone.name}
          layers={layers}
          openKey={open.key}
          dragging={buttonDrag}
          display={display}
          frameState={state}
          onOpen={showLayer}
        />
      )}
      {/* A popup opened mid-drag is first laid out off to the side, as a layer
          sliding in is; its drop targets are measured again once it's placed. */}
      {(pager || zone.collapsed) && buttonDrag && (
        <ZoneLayerRemeasure
          openKey={open.key}
          ids={[
            groupDropId(group),
            ...open.ids,
            ...open.ids.map(nestId),
            ...(zone.collapsed ? [zoneDotsId(zone.name)] : []),
          ]}
        />
      )}
      {/* A popup holds its left edge while a preview takes a button out of
          its grid, so its drop area shrinks and its dots shift without any
          row changing. */}
      {zone.collapsed && buttonDrag && (
        <Remeasure on={open.ids.join("\n")} ids={[groupDropId(group), zoneDotsId(zone.name)]} />
      )}
      {!zone.collapsed && activeId === null && (
        <ZoneCollapseButton display={display} onCollapse={() => void setZoneCollapsed(projectName, zone, true)} />
      )}
    </ZoneFrame>
  );
  if (!zone.collapsed) return frame;
  return (
    <CollapsedZone
      zone={zone}
      display={display}
      dragging={activeId !== null}
      buttonDrag={buttonDrag}
      ownsDrag={ownsDrag}
      onExpand={() => void setZoneCollapsed(projectName, zone, false)}
      onContextMenu={handleContextMenu}
    >
      {frame}
    </CollapsedZone>
  );
}
