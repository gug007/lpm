const CLOSING_MARKS = "?!.,:;*_~'\"";
const OPENING: Record<string, string> = { ")": "(", "]": "[", "}": "{" };

const count = (text: string, mark: string) => text.split(mark).length - 1;

// An address as a text has it written out, without the marks that close the
// sentence or a bracket around it. A bracket it opened itself is its own:
// wikipedia.org/wiki/Mercury_(planet).
export function linkAddress(written: string): string {
  let address = written;
  while (address) {
    const last = address[address.length - 1];
    const open = OPENING[last];
    const spare = open !== undefined && count(address, last) > count(address, open);
    if (!CLOSING_MARKS.includes(last) && !spare) break;
    address = address.slice(0, -1);
  }
  return address;
}
