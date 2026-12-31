import { expect, it } from "vitest";
import { unchecked } from "./diskUnchecked";

it.each([
  ["simulators", "no answer after 60 seconds", "Xcode's tools didn't answer for a minute"],
  ["docker", "no answer after 120 seconds", "Docker didn't answer for 2 minutes"],
  ["simulators", "simctl timed out", "Xcode's tools didn't answer in time"],
  ["previews", "Xcode's tools aren't set up.", "Xcode's tools aren't set up"],
  ["runtimes", "An error was encountered processing the command (domain=NSPOSIXErrorDomain, code=60)", "Xcode's tools answered with an error"],
  ["emulators", "the list of running programs couldn't be read", "lpm couldn't see which programs are running"],
  ["worktrees/web", "fatal: not a git repository", "Git answered with an error"],
  ["project/web", "Operation not permitted (os error 1)", "lpm isn't allowed to look in it"],
  ["cache/npm", "ENOTDIR", "It couldn't be read"],
  ["project/web", "peer not connected", "The other computer isn't connected"],
])("says in plain words why %s couldn't be checked: %s", (place, said, why) => {
  expect(unchecked(place, said)).toEqual({ why, inUse: false, unchecked: true });
});
