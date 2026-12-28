const turns = new Map<string, Promise<unknown>>();

/** Runs `act` once what was sent to `terminalId`'s question before it is in: the
 *  keys of two answers given one right after the other would mix. */
export function inTurn<T>(terminalId: string, act: () => Promise<T>): Promise<T> {
  const before = turns.get(terminalId) ?? Promise.resolve();
  const mine = before.then(act, act);
  turns.set(terminalId, mine);
  const done = () => {
    if (turns.get(terminalId) === mine) turns.delete(terminalId);
  };
  mine.then(done, done);
  return mine;
}
