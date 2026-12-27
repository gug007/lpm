import type { ReactNode } from "react";

interface Place {
  key: string;
  name: string;
}

interface BusyAgentPlaceListProps<T extends Place> {
  places: T[] | null;
  detail: (place: T) => string;
  /** What its row offers at the end. */
  action?: (place: T) => ReactNode;
  /** Rows of another kind, after the places. */
  children?: ReactNode;
}

export function BusyAgentPlaceList<T extends Place>({ places, detail, action, children }: BusyAgentPlaceListProps<T>) {
  return (
    <ul className="mt-2 max-h-40 space-y-0.5 overflow-y-auto">
      {places?.map((place) => {
        const text = detail(place);
        const offers = action?.(place);
        return (
          <li key={place.key} className={`flex gap-2 ${offers ? "items-center" : "items-baseline"}`}>
            <span className="min-w-0 truncate text-[var(--text-primary)]">{place.name}</span>
            {text && <span className="shrink-0 text-xs text-[var(--text-muted)]">{text}</span>}
            {offers}
          </li>
        );
      })}
      {children}
    </ul>
  );
}
