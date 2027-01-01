import { accountPins } from "./accountPins";
import { joinPath } from "../../path";
import { EVERY_SERVICE } from "../../projectStartProfile";
import type { ActionInfo, ProjectInfo } from "../../types";
import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import type { SeedAction, SeedService } from "../seed/types";
import { copyPortsInfo, portIn } from "./copyPorts";
import { stopServices } from "./services";
import {
  GLOBAL,
  HOME,
  addProject,
  changed,
  freeName,
  nextFolderName,
  project,
  projectFromFolder,
  projects,
  seedData,
  type Project,
} from "./state";
import { dropProjectStatus, seenStatusEntries, statusEntries } from "./status";
import { applyConfigYaml, configYaml, sshConfigYaml } from "./config";
import { playClone } from "./clone";
import { demoListed } from "./archive";

// A menu child is named by its path, as lpm names it: `deploy:production`.
function actionInfo(a: SeedAction, position: number | undefined, path = a.name): ActionInfo {
  return {
    name: path,
    label: a.label,
    emoji: a.emoji,
    color: a.color,
    cmd: a.cmd,
    cwd: a.cwd,
    env: a.env,
    confirm: a.confirm ?? false,
    display: a.display,
    layer: a.layer,
    primary: a.primary,
    prompt: a.prompt,
    type: a.type,
    reuse: a.reuse ?? false,
    position,
    popup: a.popup,
    app: a.app,
    children: a.children?.map((c) => actionInfo(c, c.position, `${path}:${c.name}`)),
  };
}

// Seeded buttons keep the order they're declared in; a saved config's carry
// the positions it sets.
function info(p: Project): ProjectInfo {
  return {
    name: p.name,
    session: p.name,
    root: p.root,
    label: p.label,
    about: p.about,
    ...accountPins(p.name),
    running: p.running.size > 0,
    services: p.services.filter((s) => p.running.has(s.name)).map((s) => serviceInfo(p, s)),
    allServices: p.services.map((s) => serviceInfo(p, s)),
    actions: p.actions.map((a, i) => actionInfo(a, p.configText === undefined ? i : a.position)),
    zones: p.zones,
    profiles: p.profiles,
    activeProfile: p.activeProfile,
    lastProfile: p.lastProfile === EVERY_SERVICE || p.profiles.some((x) => x.name === p.lastProfile) ? p.lastProfile : "",
    statusEntries: statusEntries(p.name),
    seenEntries: seenStatusEntries(p.name),
    parentName: p.parentName,
    worktree: p.worktree,
    worktreeBranch: p.worktreeBranch,
    isRemote: p.remote,
    sshHost: p.sshHost,
    ...copyPortsInfo(p),
    setup: p.setup,
    installing: p.installing,
    folderGone: p.folderGone ? p.root : undefined,
  };
}

function serviceInfo(p: Project, s: SeedService) {
  const port = portIn(p, s.port);
  const moved = port !== (s.port ?? 0) ? { configPort: s.port } : {};
  return { name: s.name, cmd: s.cmd, cwd: p.root, port, ...moved, env: s.env, dependsOn: s.dependsOn };
}

function globalInfo(): ProjectInfo {
  return {
    name: GLOBAL,
    session: GLOBAL,
    root: HOME,
    running: false,
    services: [],
    allServices: [],
    actions: [],
    zones: [],
    profiles: [],
    activeProfile: "",
    statusEntries: statusEntries(GLOBAL),
    seenEntries: seenStatusEntries(GLOBAL),
    isRemote: false,
  };
}

const detected = (p: Project) => p.services.filter((s) => s.name !== "dev").map((s) => s.name);

function remove(names: string[]): null {
  for (const name of names) {
    stopServices(name);
    dropProjectStatus(name);
    const parent = projects.get(name)?.parentName;
    projects.delete(name);
    emitEvent("project-removed", parent && !names.includes(parent) ? { name, original: parent } : { name });
  }
  changed();
  return null;
}

// A worktree's branch, left in its original with the commits on it.
function leaveBranch(name: string) {
  const copy = projects.get(name);
  const original = project(copy?.parentName ?? "");
  if (!copy?.worktree || !original) return;
  const { branch, ahead } = copy.git;
  const onlyHere = ahead > 0 ? { count: ahead, newest: "" } : undefined;
  original.git.branches.push({ name: branch, ageMs: 0, onlyHere });
}

export const projectCommands: CommandMap = {
  set_project_about: ({ name, about }) => {
    const p = project(String(name));
    if (!p) throw new Error(`project "${name}" not found`);
    const text = typeof about === "string" ? about.trim() : "";
    p.about = text || undefined;
    changed();
    return null;
  },
  link_icon: () => null,
  list_projects: () =>
    [...projects.values()].filter((p) => demoListed(p.name, p.parentName)).map(info),
  get_project: ({ name }) => {
    if (name === GLOBAL) return globalInfo();
    const p = project(String(name));
    return p ? info(p) : null;
  },
  browse_folder: ({ defaultDir }) => joinPath(String(defaultDir || "~/Projects"), nextFolderName()),
  create_project: ({ name, root }) => {
    const existing = [...projects.values()].find((p) => p.root === root);
    if (existing) return { name: existing.name, existing: true, services: [] };
    const created = addProject(projectFromFolder(freeName(String(name)), String(root)));
    return { name: created.name, existing: false, services: detected(created) };
  },
  create_project_from_clone: ({ name, destParent, cloneId }) =>
    playClone(cloneId ? String(cloneId) : undefined).then(() =>
      detected(addProject(projectFromFolder(String(name), joinPath(String(destParent), String(name))))),
    ),
  create_ssh_project: ({ name, ssh }) => {
    const { host, user, dir } = ssh as { host?: string; user?: string; dir?: string };
    if (!host?.trim()) throw new Error("ssh host is required");
    if (!user?.trim()) throw new Error("ssh user is required");
    const p = projectFromFolder(String(name), dir?.trim() || HOME, true);
    p.sshHost = host;
    p.services = [{ name: "shell", cmd: "$SHELL -l", log: [{ text: `Last login on ${host}`, at: 400 }] }];
    p.configText = sshConfigYaml(p, ssh as Record<string, unknown>);
    addProject(p);
    return null;
  },
  list_ssh_hosts: () =>
    seedData().sshHosts.map((h) => ({
      name: h.alias,
      hostName: h.host,
      user: h.user,
      port: h.port,
      identityFile: "~/.ssh/id_ed25519",
    })),
  project_folder_gone: ({ name }) => !!project(String(name))?.folderGone,
  locate_imported_project: ({ project: name, folder }) => {
    const p = project(String(name));
    if (!p) return [];
    p.root = String(folder).replace(/^~(?=\/)/, HOME);
    p.folderGone = undefined;
    changed();
    return [{ project: p.name, root: String(folder) }];
  },
  remove_project: ({ name, keepBranch }) => {
    if (keepBranch) leaveBranch(String(name));
    return remove([String(name)]);
  },
  remove_projects: ({ names }) => remove(names as string[]),
  remove_project_cascade: ({ name }) =>
    remove([...projects.values()].filter((p) => p.name === name || p.parentName === name).map((p) => p.name)),
  read_config: ({ name }) => {
    const p = project(String(name));
    return p ? configYaml(p) : "";
  },
  read_repo_config: ({ name }) => project(String(name))?.files[".lpm.yml"] ?? "",
  save_config: ({ name, content }) => {
    const p = project(String(name));
    if (p) applyConfigYaml(p, String(content));
    changed();
    return null;
  },
};
