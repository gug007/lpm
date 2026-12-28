// Process-tree termination (macOS). Both stop paths — terminal close (pty.rs)
// and service-pane kill (sessionpane.rs) — used to signal a single pid. A shell
// killed alone can't forward the signal to a dev server it launched, so
// node/next-server grandchildren reparent to launchd and keep burning CPU. We
// instead reap the whole tree: signal the leader's process group (portable-pty
// setsids the pane shell, so the group leader == the shell pid) plus a ps-ppid
// descendant walk as a backstop for grandchildren that started their own group.
//
// Windows has neither signals nor process groups: the tree comes from a
// Toolhelp snapshot (procwin.rs) and every process in it is ended outright.
// Service panes get their grace period before that, as a typed ^C
// (panestop.rs).
#[cfg(unix)]
use std::collections::{HashMap, HashSet};
use std::thread;
use std::time::{Duration, Instant};

pub(crate) const POLL_MS: u64 = 50;
pub(crate) const TERM_TIMEOUT_MS: u64 = 3000;

/// pid -> its direct children for every process on the machine, from one `ps`
/// scan. Empty when ps is unavailable — callers then reap only the roots.
#[cfg(unix)]
fn children_map() -> HashMap<i32, Vec<i32>> {
    let mut children: HashMap<i32, Vec<i32>> = HashMap::new();
    if let Ok(o) = crate::osproc::command("ps")
        .args(["-e", "-o", "pid=,ppid="])
        .output()
    {
        for line in String::from_utf8_lossy(&o.stdout).lines() {
            let mut f = line.split_whitespace();
            if let (Some(pid), Some(ppid)) = (f.next(), f.next()) {
                if let (Ok(pid), Ok(ppid)) = (pid.parse::<i32>(), ppid.parse::<i32>()) {
                    children.entry(ppid).or_default().push(pid);
                }
            }
        }
    }
    children
}

/// Every process in the subtrees rooted at `roots` (roots included), from a
/// single process-table snapshot. Capture this BEFORE killing the roots — once
/// they die their children reparent to launchd and drop out of the walk.
#[cfg(unix)]
pub(crate) fn trees(roots: &[i32]) -> Vec<i32> {
    let mut stack: Vec<i32> = roots.iter().copied().filter(|&p| p > 1).collect();
    if stack.is_empty() {
        return Vec::new();
    }
    let children = children_map();
    let mut seen: HashSet<i32> = HashSet::new();
    let mut out = Vec::new();
    while let Some(pid) = stack.pop() {
        if pid <= 1 || !seen.insert(pid) {
            continue;
        }
        out.push(pid);
        if let Some(kids) = children.get(&pid) {
            stack.extend(kids);
        }
    }
    out
}

#[cfg(windows)]
pub(crate) fn trees(roots: &[i32]) -> Vec<i32> {
    let roots: Vec<u32> = roots
        .iter()
        .filter(|&&p| p > 1)
        .map(|&p| p as u32)
        .collect();
    if roots.is_empty() {
        return Vec::new();
    }
    crate::procwin::trees(&roots)
        .into_iter()
        .map(|p| p as i32)
        .collect()
}

#[cfg(unix)]
fn signal_all(pids: &[i32], sig: i32) {
    for &pid in pids {
        // pid <= 1 would make -pid target our own group (0) or broadcast (-1) —
        // never let that happen.
        if pid <= 1 {
            continue;
        }
        unsafe {
            libc::kill(-pid, sig); // process group led by pid (setsid leaders)
            libc::kill(pid, sig); // and the process itself, if it leads no group
        }
    }
}

/// SIGTERM the pids (and their groups), poll until they exit, and SIGKILL only
/// the survivors. A fixed short grace forced TERM->KILL onto stateful services
/// (postgres/mysql/redis) in ~200ms — a crash + recovery on every project stop.
/// Polling instead means well-behaved processes are confirmed dead in <100ms
/// and only TERM-ignoring trees wait out the full timeout. Blocking — callers
/// that must not stall use the *_async entry points.
#[cfg(unix)]
pub(crate) fn kill_pids(pids: &[i32]) {
    let mut survivors: Vec<i32> = pids.iter().copied().filter(|&p| p > 1).collect();
    if survivors.is_empty() {
        return;
    }
    signal_all(&survivors, libc::SIGTERM);
    let deadline = Instant::now() + Duration::from_millis(TERM_TIMEOUT_MS);
    loop {
        // kill(pid, 0) probes liveness without signalling; a zombie reads dead
        // as soon as its parent reaps it (pty flush thread / daemon / launchd).
        survivors.retain(|&p| unsafe { libc::kill(p, 0) == 0 });
        if survivors.is_empty() {
            return;
        }
        if Instant::now() >= deadline {
            break;
        }
        thread::sleep(Duration::from_millis(POLL_MS));
    }
    signal_all(&survivors, libc::SIGKILL);
}

/// End the pids, children before parents (`trees` lists parents first) so a
/// supervisor can't respawn a worker in the gap, then wait until they are
/// gone. TerminateProcess is already the hard kill, so there is no second
/// phase; and since Windows hands a freed pid out again quickly, a process
/// counts as still there only while its creation time matches too.
#[cfg(windows)]
pub(crate) fn kill_pids(pids: &[i32]) {
    let mut survivors: Vec<(u32, Option<u64>)> = pids
        .iter()
        .filter(|&&p| p > 1)
        .map(|&p| (p as u32, crate::procwin::created(p as u32)))
        .collect();
    for &(pid, _) in survivors.iter().rev() {
        crate::osproc::kill(pid);
    }
    let deadline = Instant::now() + Duration::from_millis(TERM_TIMEOUT_MS);
    loop {
        survivors.retain(|&(pid, born)| {
            born.is_some() && crate::procwin::created(pid) == born && crate::osproc::is_alive(pid)
        });
        if survivors.is_empty() || Instant::now() >= deadline {
            return;
        }
        thread::sleep(Duration::from_millis(POLL_MS));
    }
}

/// End a terminal's tree and wait until it is gone: what runs in the shell gets
/// the TERM grace to save its work, then the shell, which ignores SIGTERM while
/// interactive and would hold the wait for the whole timeout, is killed.
#[cfg(unix)]
pub(crate) fn end_shell_tree(shell: i32) {
    let children: Vec<i32> = trees(&[shell])
        .into_iter()
        .filter(|&p| p != shell)
        .collect();
    kill_pids(&children);
    signal_all(&[shell], libc::SIGKILL);
}

#[cfg(windows)]
pub(crate) fn end_shell_tree(shell: i32) {
    kill_pids(&trees(&[shell]));
}

/// Reap an already-snapshotted set of pids on a background thread. Callers that
/// must snapshot before an external teardown (a session kill reparents the
/// children synchronously) capture `trees(..)` first, then hand it here.
pub(crate) fn kill_pids_async(pids: Vec<i32>) {
    if pids.is_empty() {
        return;
    }
    thread::spawn(move || kill_pids(&pids));
}

/// Hang up `pid`'s tree as a closed terminal would, then reap what is left. An
/// interactive shell ignores SIGTERM and goes on to the next command of its line
/// once the current one dies; a hangup ends it. Blocking, as `kill_pids` is.
pub(crate) fn hang_up_tree(pid: i32) {
    if pid <= 1 {
        return;
    }
    let pids = trees(&[pid]);
    #[cfg(unix)]
    signal_all(&pids, libc::SIGHUP);
    kill_pids(&pids);
}

/// `hang_up_tree` on a background thread.
pub(crate) fn hang_up_tree_async(pid: i32) {
    thread::spawn(move || hang_up_tree(pid));
}

/// Snapshot `pid`'s tree and reap it, all on a background thread. For callers
/// that own the only kill of `pid` (a pty child nothing else touches), so the
/// snapshot is race-free without blocking the caller.
pub(crate) fn kill_tree_async(pid: i32) {
    if pid <= 1 {
        return;
    }
    thread::spawn(move || kill_pids(&trees(&[pid])));
}
