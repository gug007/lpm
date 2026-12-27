import { CreateProjectFromClone, StartCloneProject } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { prefixName, prefixRoot } from "../peer/markers";
import { LostPeerError, watchPeerLoss } from "../peer/peerLoss";
import { serviceNames } from "../store/adoptProject";

export interface CloneRequest {
  url: string;
  branch: string;
  destParent: string;
  name: string;
  // The paired computer it goes to, or null for this one.
  target: { slug: string; alias: string } | null;
}

// The project's name in this window, marked with its computer.
export const clonedProjectName = ({ name, target }: CloneRequest) => (target ? prefixName(target.slug, name) : name);

// Wait for a clone started on a peer via StartCloneProject to finish. Resolves on
// the matching `clone-done` (peer payloads arrive translated, so match on the
// prefixed name); rejects on a clone error, or with LostPeerError if the peer
// disconnects mid-clone. Listeners are torn down on settle or via `cancel`, so no
// global subscription leaks when the start call itself fails.
function waitForRemoteClone(prefixedName: string, slug: string): { promise: Promise<void>; cancel: () => void } {
  let cleanup = () => {};
  const promise = new Promise<void>((resolve, reject) => {
    let off = () => {};
    let offPeer = () => {};
    cleanup = () => {
      off();
      offPeer();
    };
    off = EventsOn("clone-done", (payload) => {
      const p = payload as { name?: string; ok?: boolean; error?: string } | null;
      if (!p || p.name !== prefixedName) return;
      cleanup();
      if (p.ok) resolve();
      else reject(new Error(p.error || "Clone failed"));
    });
    offPeer = watchPeerLoss(slug, () => {
      cleanup();
      reject(new LostPeerError());
    });
  });
  return { promise, cancel: () => cleanup() };
}

// Clones and registers the project, answering with the services found in it. A
// paired computer clones on a background thread, since that can outlast the peer
// dispatch timeout, and reports the result via `clone-done`.
export async function performClone(request: CloneRequest, cloneId: string): Promise<string[]> {
  const { name, url, branch, destParent, target } = request;
  if (!target) return serviceNames(await CreateProjectFromClone(name, url, branch, destParent, cloneId));
  const waiter = waitForRemoteClone(clonedProjectName(request), target.slug);
  try {
    await StartCloneProject(name, url, branch, prefixRoot(target.slug, destParent), cloneId);
  } catch (err) {
    waiter.cancel();
    throw err;
  }
  await waiter.promise;
  return [];
}
