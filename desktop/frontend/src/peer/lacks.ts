/** Whether `err` is a paired computer's lpm being too old to have `command`. */
export function peerLacks(command: string, err: unknown): boolean {
  const said = err instanceof Error ? err.message : String(err);
  return said.includes(command) && /not found/i.test(said);
}
