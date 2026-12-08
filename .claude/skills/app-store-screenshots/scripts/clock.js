// 9:41 on every clock. An iPhone or iPad takes it as a status bar override, with a
// date for the Lock Screen. A Watch has no override and follows the Mac's clock, but
// booting it in a made-up time zone moves its clock, so it can be about to turn 9:41.
const { execFileSync } = require("child_process");

const MINUTE = 60_000;
const SHOWN = 9 * 60 + 41;

const sleep = (s) => execFileSync("sleep", [String(s)]);

function today941() {
  const at = new Date();
  at.setHours(9, 41, 0, 0);
  return at.toISOString();
}

/** A zone where it turns 9:41 `lead` minutes from now, and when that is. */
function zoneFor941(lead) {
  const at = (Math.floor(Date.now() / MINUTE) + lead) * MINUTE;
  const utc = (at / MINUTE) % 1440;
  const east = ((SHOWN - utc + 720 + 1440) % 1440) - 720;
  const two = (n) => String(n).padStart(2, "0");
  return { tz: `GMT${east < 0 ? "-" : "+"}${two(Math.floor(Math.abs(east) / 60))}${two(Math.abs(east) % 60)}`, at };
}

/** Waits for 9:41; false when it has already passed. */
function await941(at) {
  // A busy Watch redraws its clock late.
  const ms = at + 15_000 - Date.now();
  if (ms > 0) sleep(ms / 1000);
  return Date.now() < at + MINUTE - 3000;
}

module.exports = { sleep, today941, zoneFor941, await941 };
