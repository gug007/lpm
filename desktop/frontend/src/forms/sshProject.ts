import { z } from "zod";
import type { main } from "../../bridge/models";
import type { SshTarget } from "../peer/sshTarget";
import { hostLineProblem } from "./sshHostLine";
import { portInputSchema, projectNameSchema, sshHostSchema, sshUserSchema } from "./schemas";

export const sshProjectSchema = z.object({
  name: projectNameSchema,
  host: sshHostSchema.superRefine((text, ctx) => {
    const problem = hostLineProblem(text);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  }),
  user: sshUserSchema,
  port: portInputSchema,
  key: z.string().trim(),
  dir: z.string().trim(),
});

export type SshProjectForm = z.infer<typeof sshProjectSchema>;

export const EMPTY_SSH_PROJECT: SshProjectForm = { name: "", host: "", user: "", port: "", key: "", dir: "" };

const portText = (port?: number) => (port && port > 0 ? String(port) : "");

// The form with a server filled in and the rest left to the person.
export function sshProjectOn(server: SshTarget): SshProjectForm {
  return {
    ...EMPTY_SSH_PROJECT,
    host: server.host,
    user: server.user,
    port: portText(server.port),
    key: server.key,
  };
}

// What this computer's SSH config says about a server. The Host alias is what's
// kept, not its HostName, so OpenSSH still applies alias-scoped options such as
// ProxyJump, ProxyCommand, and canonical HostName.
export function sshConfigFields(h: main.SSHConfigHost): Pick<SshProjectForm, "host" | "user" | "port" | "key"> {
  return { host: h.name, user: h.user, port: portText(h.port), key: h.identityFile };
}

export function sshTargetOf(form: SshProjectForm): SshTarget {
  return {
    host: form.host.trim(),
    user: form.user.trim(),
    port: Number(form.port) || 0,
    key: form.key.trim(),
  };
}
