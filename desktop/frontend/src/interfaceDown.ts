// The recovery screen stands in for the whole interface after it crashed. The
// views it replaced unmount as a closed project's would, but what they ran keeps
// going, as through a reload: Try again or Reload window takes it back.
let down = false;

export function interfaceDown(): boolean {
  return down;
}

export function setInterfaceDown(next: boolean): void {
  down = next;
}
