// The kitty keyboard protocol reports numpad Enter as a key of its own
// (CSI 57414 u), and programs that only bind "return" never act on it:
// opencode's question and permission prompts ignore the key. Nothing a
// terminal runs needs the two told apart, so xterm is shown the main Enter.
export function numpadEnterAsEnter(e: KeyboardEvent): void {
  if (e.code === "NumpadEnter") Object.defineProperty(e, "code", { value: "Enter" });
}
