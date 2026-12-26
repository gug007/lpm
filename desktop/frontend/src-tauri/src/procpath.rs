// A process and the ones above it, read one at a time: how an agent's hook
// report finds its way up to its pane without listing every process on the
// machine. Each name is what `ps -o comm=` prints for it, so a walk over this
// path reads the same as one over a full `ps` table.
use std::path::PathBuf;

/// (parent pid, name) for `pid`; None when it is gone or not ours to read.
#[cfg(target_os = "macos")]
pub fn entry(pid: i32) -> Option<(i32, String)> {
    Some((bsd_info(pid)?.pbi_ppid as i32, argv0(pid)?))
}

#[cfg(target_os = "macos")]
fn bsd_info(pid: i32) -> Option<libc::proc_bsdinfo> {
    let mut info: libc::proc_bsdinfo = unsafe { std::mem::zeroed() };
    let size = std::mem::size_of::<libc::proc_bsdinfo>() as libc::c_int;
    let got = unsafe {
        libc::proc_pidinfo(
            pid,
            libc::PROC_PIDTBSDINFO,
            0,
            (&mut info as *mut libc::proc_bsdinfo).cast(),
            size,
        )
    };
    (got == size).then_some(info)
}

/// argv[0], the name macOS `ps` shows: after the argument count and the
/// executable's path with its NUL padding.
#[cfg(target_os = "macos")]
fn argv0(pid: i32) -> Option<String> {
    let mut mib = [libc::CTL_KERN, libc::KERN_PROCARGS2, pid];
    let mut len: libc::size_t = 0;
    let sized = unsafe {
        libc::sysctl(mib.as_mut_ptr(), 3, std::ptr::null_mut(), &mut len, std::ptr::null_mut(), 0)
    };
    if sized != 0 || len == 0 {
        return None;
    }
    let mut buf = vec![0u8; len];
    let read = unsafe {
        libc::sysctl(mib.as_mut_ptr(), 3, buf.as_mut_ptr().cast(), &mut len, std::ptr::null_mut(), 0)
    };
    if read != 0 {
        return None;
    }
    buf.truncate(len);
    let args = buf.get(std::mem::size_of::<libc::c_int>()..)?;
    let padded = &args[args.iter().position(|&b| b == 0)?..];
    let arg = &padded[padded.iter().position(|&b| b != 0)?..];
    let end = arg.iter().position(|&b| b == 0).unwrap_or(arg.len());
    Some(String::from_utf8_lossy(&arg[..end]).trim_end().to_string())
}

#[cfg(target_os = "linux")]
pub fn entry(pid: i32) -> Option<(i32, String)> {
    let (comm, fields) = stat(pid)?;
    Some((fields.get(1)?.parse().ok()?, comm))
}

/// The process's name, and the fields after it: its state, its parent and so on.
/// The name can hold spaces and parentheses.
#[cfg(target_os = "linux")]
fn stat(pid: i32) -> Option<(String, Vec<String>)> {
    let stat = std::fs::read_to_string(format!("/proc/{pid}/stat")).ok()?;
    let (before, after) = stat.rsplit_once(')')?;
    let (_, comm) = before.split_once('(')?;
    let fields = after.split_whitespace().map(str::to_string).collect();
    Some((comm.to_string(), fields))
}

/// The folder `pid` works in; None when it is gone or not ours to read.
#[cfg(target_os = "macos")]
pub fn folder(pid: i32) -> Option<PathBuf> {
    use std::os::unix::ffi::OsStrExt;
    let mut info: libc::proc_vnodepathinfo = unsafe { std::mem::zeroed() };
    let size = std::mem::size_of::<libc::proc_vnodepathinfo>() as libc::c_int;
    let got = unsafe {
        libc::proc_pidinfo(
            pid,
            libc::PROC_PIDVNODEPATHINFO,
            0,
            (&mut info as *mut libc::proc_vnodepathinfo).cast(),
            size,
        )
    };
    if got != size {
        return None;
    }
    let path: Vec<u8> = info
        .pvi_cdir
        .vip_path
        .iter()
        .flatten()
        .map(|&c| c as u8)
        .take_while(|&b| b != 0)
        .collect();
    (!path.is_empty()).then(|| PathBuf::from(std::ffi::OsStr::from_bytes(&path)))
}

#[cfg(target_os = "linux")]
pub fn folder(pid: i32) -> Option<PathBuf> {
    std::fs::read_link(format!("/proc/{pid}/cwd")).ok()
}

/// The file `pid` runs; None when it is gone or not ours to read.
#[cfg(target_os = "macos")]
pub fn program(pid: i32) -> Option<PathBuf> {
    use std::os::unix::ffi::OsStrExt;
    let mut path = vec![0u8; libc::PROC_PIDPATHINFO_MAXSIZE as usize];
    let len = unsafe { libc::proc_pidpath(pid, path.as_mut_ptr().cast(), path.len() as u32) };
    path.truncate(usize::try_from(len).ok().filter(|len| *len > 0)?);
    Some(PathBuf::from(std::ffi::OsStr::from_bytes(&path)))
}

#[cfg(target_os = "linux")]
pub fn program(pid: i32) -> Option<PathBuf> {
    std::fs::read_link(format!("/proc/{pid}/exe")).ok()
}

/// Whether `pid` has a terminal it can be typed into.
#[cfg(target_os = "macos")]
pub fn has_terminal(pid: i32) -> bool {
    bsd_info(pid).is_some_and(|info| info.e_tdev != u32::MAX && info.e_tdev != 0)
}

#[cfg(target_os = "linux")]
pub fn has_terminal(pid: i32) -> bool {
    stat(pid)
        .and_then(|(_, fields)| fields.get(4)?.parse::<i64>().ok())
        .is_some_and(|tty| tty != 0)
}

/// (pid, parent pid, name) from `pid` up to `stop` or a child of init, at most
/// `depth` of them. None when one on the way can't be read, so the caller can
/// fall back to a full process list.
pub fn ancestry(pid: i32, stop: i32, depth: usize) -> Option<Vec<(i32, i32, String)>> {
    let mut path = Vec::new();
    let mut at = pid;
    for _ in 0..depth {
        let (ppid, comm) = entry(at)?;
        path.push((at, ppid, comm));
        if at == stop || ppid <= 1 {
            break;
        }
        at = ppid;
    }
    Some(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ps(pid: i32) -> (i32, String) {
        let out = std::process::Command::new("ps")
            .args(["-o", "ppid=,comm=", "-p", &pid.to_string()])
            .output()
            .unwrap();
        let line = String::from_utf8_lossy(&out.stdout).trim().to_string();
        let (ppid, comm) = line.split_once(char::is_whitespace).unwrap();
        (ppid.parse().unwrap(), comm.trim().to_string())
    }

    #[test]
    fn a_process_reads_as_ps_shows_it() {
        let me = std::process::id() as i32;
        let parent = unsafe { libc::getppid() };
        assert_eq!(entry(me), Some(ps(me)));
        assert_eq!(entry(parent), Some(ps(parent)));
    }

    #[test]
    fn a_process_says_which_file_it_runs() {
        let own = std::env::current_exe().unwrap().canonicalize().unwrap();
        assert_eq!(program(std::process::id() as i32), Some(own));
        assert_eq!(program(-1), None);
    }

    #[test]
    fn the_path_climbs_to_where_it_is_told_to_stop() {
        let me = std::process::id() as i32;
        let parent = unsafe { libc::getppid() };
        let path = ancestry(me, parent, 64).unwrap();
        assert_eq!(path.iter().map(|p| p.0).collect::<Vec<_>>(), [me, parent]);
        assert_eq!(path[0].1, parent);
        assert_eq!(ancestry(me, me, 64).unwrap().len(), 1);
        assert_eq!(ancestry(i32::MAX, 1, 64), None);
    }
}
