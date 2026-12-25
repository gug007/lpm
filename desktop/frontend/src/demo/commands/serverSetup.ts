import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { wait } from "../wait";
import { SERVER_SETUP_EVENT, type SetupAnswers, type SetupStep } from "../../peer/serverSetup";

const TARBALL = 38_681_909;
const STEP_MS = 450;

// Setting up a server, played on a pretend Ubuntu box: it asks for sudo's
// password once, downloads and installs, and stops short of pairing, since
// there is no machine to pair with.
async function playSetup(args: Record<string, unknown>) {
  const id = String(args.setupId ?? "");
  const answers = (args.answers ?? {}) as SetupAnswers;
  const send = (step: SetupStep, state: string, extra: Record<string, unknown> = {}) =>
    emitEvent(SERVER_SETUP_EVENT, { id, step, state, ...extra });

  send("reach", "active");
  await wait(STEP_MS);
  send("reach", "done");
  send("check", "active");
  await wait(STEP_MS);
  if (!answers.sudoPassword) return { needs: { kind: "sudoPassword", retry: false } };
  send("check", "done", { detail: "Ubuntu 24.04.1 LTS · x86-64" });
  for (let part = 0; part <= 8; part++) {
    send("download", "active", { bytes: Math.round((TARBALL * part) / 8), total: TARBALL });
    await wait(STEP_MS / 2);
  }
  send("download", "done");
  for (const detail of [
    "Installing the system libraries lpm needs",
    "Copying lpm into place",
    "Starting lpm",
  ]) {
    send("install", "active", { detail });
    await wait(STEP_MS * 2);
  }
  send("install", "done");
  send("pair", "active");
  await wait(STEP_MS);
  throw new Error("This is a demo, so there's no server to pair with. Download lpm to set up a real one.");
}

// A server at a new address, which nobody in a demo has.
async function playAddressCheck() {
  await wait(STEP_MS);
  throw new Error("This is a demo, so there's no server at that address. Download lpm to connect to a real one.");
}

export const serverSetupCommands: CommandMap = {
  peer_add_ssh_host: playSetup,
  peer_check_ssh_address: playAddressCheck,
};
