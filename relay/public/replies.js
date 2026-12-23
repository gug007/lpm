// A program's question about colors is for the terminal it runs in, on the host. This
// page's xterm.js answers it too, late, and that is typed into the program's prompt.
export function isColorReport(data) {
  return /^\x1b\](?:4;\d+|1[0-2]);rgb:/.test(data);
}
