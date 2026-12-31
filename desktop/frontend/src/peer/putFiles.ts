import { ListDirEntries, PeerPutFile, PeerState } from "../../bridge/commands";
import { basename } from "../path";
import { peerSlugOf, stripMarker } from "./markers";
import { newUploadToken } from "./uploadFiles";
import { trackPeerUpload } from "./uploadProgress";
import { peerAlias, type PeerStateShape } from "./usePeerState";

/** Files of this computer for `dir`, a folder of the project at `root` on
 *  another one. "" is the project's own folder. */
export interface PutRequest {
  root: string;
  dir: string;
  paths: string[];
}

export const placeIn = (dir: string, path: string) => (dir ? `${dir}/${basename(path)}` : basename(path));

/** Why files can't be put there, null when they can. */
export async function putBlocked(root: string): Promise<string | null> {
  const slug = peerSlugOf(root);
  const peers = ((await PeerState()) as PeerStateShape | null)?.peers ?? [];
  const peer = peers.find((p) => p.slug === slug);
  const name = peerAlias(peers, slug ?? "");
  if (!peer?.connected) return `${name} isn't connected`;
  return peer.supportsFilePut ? null : `Update lpm on ${name} to upload files to it`;
}

/** The names of `paths` that `dir` already has, asked of the other computer. */
export async function takenNames({ root, dir, paths }: PutRequest): Promise<string[]> {
  const entries = ((await ListDirEntries(root, dir)) ?? []) as { name: string }[];
  const there = new Set(entries.map((entry) => entry.name));
  return paths.map((path) => basename(path)).filter((name) => there.has(name));
}

/** Sends one file. One already there is only replaced when `replace` is set. */
export async function putFile(root: string, dir: string, path: string, replace: boolean): Promise<string> {
  const slug = peerSlugOf(root) ?? "";
  const rel = placeIn(dir, path);
  const token = newUploadToken();
  await trackPeerUpload(token, slug, basename(path), PeerPutFile(slug, stripMarker(root), rel, path, replace, token));
  return rel;
}
