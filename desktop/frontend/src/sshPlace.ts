import { parseSshTarget, sshAccount } from "./peer/sshTarget";
import { isPlainObject } from "./yamlSync";

// Where an SSH project lives, as its config form shows it: `server` is the
// account and the server in one, the way people type it.
export interface SshPlace {
  server: string;
  port: string;
  key: string;
  dir: string;
}

const text = (v: unknown) => (v === undefined || v === null ? "" : String(v));

const place = (ssh: Record<string, unknown>): SshPlace => ({
  server: sshAccount({ user: text(ssh.user), host: text(ssh.host), port: 0, key: "" }),
  port: Number(ssh.port) === 0 ? "" : text(ssh.port),
  key: text(ssh.key),
  dir: text(ssh.dir),
});

/** Null for a project that isn't on a server: one without the block, or with
 *  half of it beside a folder of its own, which lpm opens on this computer. */
export function readSshPlace(ssh: unknown, root: unknown): SshPlace | null {
  if (!isPlainObject(ssh)) return null;
  if (root && !(ssh.host && ssh.user)) return null;
  return place(ssh);
}

/** Why `server` isn't written to the file yet. */
export function serverProblem(server: string): string | null {
  if (!server.trim()) return "Not saved until it has a user and a server, like deploy@staging.";
  const target = parseSshTarget(server);
  if (!target) return "Not saved: write it as user@server.";
  return target.user ? null : `Not saved until it has a user, like deploy@${target.host}.`;
}

export function portProblem(port: string): string | null {
  const n = Number(port.trim() || 22);
  return Number.isInteger(n) && n >= 1 && n <= 65535 ? null : "Not saved: use 1–65535.";
}

/** A port or a key typed along with the server, moved to their own fields. */
export function settled(typed: SshPlace): SshPlace {
  const target = serverProblem(typed.server) ? null : parseSshTarget(typed.server);
  if (!target) return typed;
  return {
    ...typed,
    server: sshAccount(target),
    port: target.port ? String(target.port) : typed.port,
    key: target.key || typed.key,
  };
}

/** The file's `ssh` block with the form's changes: a field the form didn't
 *  change stays as it is written, and one left empty isn't in it. */
export function writeSshPlace(original: unknown, form: SshPlace): Record<string, unknown> {
  const ssh = isPlainObject(original) ? { ...original } : {};
  const was = place(ssh);
  const now = form.server === was.server ? form : settled(form);
  const put = (field: "port" | "key" | "dir", value: unknown) => {
    if (value) ssh[field] = value;
    else delete ssh[field];
  };
  if (now.server !== was.server && !serverProblem(now.server)) {
    const target = parseSshTarget(now.server);
    ssh.host = target?.host;
    ssh.user = target?.user;
  }
  if (now.port !== was.port && !portProblem(now.port)) put("port", Number(now.port));
  if (now.key !== was.key) put("key", now.key.trim());
  if (now.dir !== was.dir) put("dir", now.dir.trim());
  return ssh;
}

/** Whether two are different places to run something in. */
export function movedPlace(a: SshPlace, b: SshPlace): boolean {
  const at = (p: SshPlace) => {
    const { server, port, dir } = settled(p);
    return [server.trim(), port.trim() || "22", dir.trim()].join("\n");
  };
  return at(a) !== at(b);
}
