// Why a login wasn't saved, under the field that's wrong.
export function FieldProblem({
  id,
  children,
}: {
  id: string;
  children: string;
}) {
  return (
    <p
      id={id}
      role="alert"
      className="text-[11.5px] leading-snug text-[var(--accent-red-text)]"
    >
      {children}
    </p>
  );
}
