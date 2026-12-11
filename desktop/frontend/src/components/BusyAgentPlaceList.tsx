interface Place {
  key: string;
  name: string;
}

interface BusyAgentPlaceListProps<T extends Place> {
  places: T[] | null;
  detail: (place: T) => string;
}

export function BusyAgentPlaceList<T extends Place>({ places, detail }: BusyAgentPlaceListProps<T>) {
  return (
    <ul className="mt-2 max-h-40 space-y-0.5 overflow-y-auto">
      {places?.map((place) => {
        const text = detail(place);
        return (
          <li key={place.key} className="flex items-baseline gap-2">
            <span className="min-w-0 truncate text-[var(--text-primary)]">{place.name}</span>
            {text && <span className="shrink-0 text-xs text-[var(--text-muted)]">{text}</span>}
          </li>
        );
      })}
    </ul>
  );
}
