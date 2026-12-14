const HEAD =
  "M4.2 17.6a7.8 7.8 0 0 1 15.6 0zM8.1 14.6a1 1 0 1 0 2 0 1 1 0 1 0-2 0zM13.9 14.6a1 1 0 1 0 2 0 1 1 0 1 0-2 0z";

export function AndroidMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path fill="currentColor" fillRule="evenodd" d={HEAD} />
      <path
        d="M7.7 11.2 6 8.4M16.3 11.2 18 8.4"
        stroke="currentColor"
        strokeWidth={1.7}
        strokeLinecap="round"
      />
    </svg>
  );
}
