import { create } from "zustand";

/** Which terminals or tabs something is true of. Setting what already is so tells
 *  nobody. */
export function createFlagStore() {
  const useFlags = create<Record<string, true>>(() => ({}));
  const set = (id: string, on: boolean): void =>
    useFlags.setState((state) => {
      if (!!state[id] === on) return state;
      if (on) return { ...state, [id]: true };
      const { [id]: _gone, ...rest } = state;
      return rest;
    }, true);
  const useFlag = (id: string): boolean => useFlags((state) => !!state[id]);
  const isOn = (id: string): boolean => !!useFlags.getState()[id];
  return { set, useFlag, isOn };
}
