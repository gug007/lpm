// The app's one on/off switch, as a look only: the button around it owns the
// click and the switch role. Toggle is the same switch as a button of its own.
export function Switch({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={`inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full transition-colors duration-200 ease-out ${
        checked ? "bg-[var(--accent-green)]" : "bg-[var(--bg-active)]"
      }`}
    >
      <span
        className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.3)] transition-transform duration-200 ease-out ${
          checked ? "translate-x-[18px]" : "translate-x-0.5"
        }`}
      />
    </span>
  );
}
