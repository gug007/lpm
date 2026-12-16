// Which service's pane each listening TCP port runs under, for a project's port
// chips. This runs every few seconds while a project is on screen, so macOS
// answers it in-process from libproc: the parent of every process, then the
// listening sockets of only the processes inside the project's panes. That is
// the same set the system-wide `ps` + `lsof` pair finds, without starting either.
// Other platforms keep that pair (`ss` on Linux, the IP Helper tables on Windows).
use std::collections::HashMap;

/// (service, port) for every TCP port in LISTEN held by a process inside one of
/// `panes` (pane pid -> service), found by walking each process up to its pane.
#[cfg(target_os = "macos")]
pub(crate) fn owned_listeners(panes: &HashMap<i64, String>) -> Vec<(String, i64)> {
    if panes.is_empty() {
        return Vec::new();
    }
    let parents: HashMap<i64, i64> = crate::osproc::process_starts()
        .into_iter()
        .map(|(pid, ppid, _)| (i64::from(pid), i64::from(ppid)))
        .collect();
    let mut out = Vec::new();
    for &pid in parents.keys() {
        if let Some(service) = crate::ports::walk_to_owner(pid, panes, &parents) {
            out.extend(mac::listen_ports(pid).into_iter().map(|port| (service.clone(), port)));
        }
    }
    out
}

#[cfg(not(target_os = "macos"))]
pub(crate) fn owned_listeners(panes: &HashMap<i64, String>) -> Vec<(String, i64)> {
    let parents = crate::ports::process_parents();
    crate::portsprobe::listening_ports()
        .into_iter()
        .filter_map(|(pid, port)| Some((crate::ports::walk_to_owner(pid, panes, &parents)?, port)))
        .collect()
}

#[cfg(target_os = "macos")]
mod mac {
    // <sys/proc_info.h>, which the libc crate leaves out: a `struct
    // socket_fdinfo` is read as bytes at these offsets (checked against the SDK
    // headers, and by the tests, which listen on a port and find it).
    const PROC_PIDFDSOCKETINFO: libc::c_int = 3;
    const PROX_FDTYPE_SOCKET: u32 = 2;
    const SOCKINFO_TCP: i32 = 2;
    const TSI_S_LISTEN: i32 = 1;
    const SOCKET_FDINFO_SIZE: usize = 792;
    const SOI_KIND: usize = 256;
    const TCP_LOCAL_PORT: usize = 268;
    const TCP_STATE: usize = 344;

    /// The TCP ports `pid` listens on; empty for a process this user may not read.
    pub(super) fn listen_ports(pid: i64) -> Vec<i64> {
        let Ok(pid) = libc::c_int::try_from(pid) else {
            return Vec::new();
        };
        let mut ports = Vec::new();
        for fd in socket_fds(pid) {
            let mut info = [0u64; SOCKET_FDINFO_SIZE / 8];
            let got = unsafe {
                libc::proc_pidfdinfo(
                    pid,
                    fd,
                    PROC_PIDFDSOCKETINFO,
                    info.as_mut_ptr().cast(),
                    SOCKET_FDINFO_SIZE as libc::c_int,
                )
            };
            if got as usize != SOCKET_FDINFO_SIZE {
                continue;
            }
            let bytes: &[u8] =
                unsafe { std::slice::from_raw_parts(info.as_ptr().cast(), SOCKET_FDINFO_SIZE) };
            let int_at = |at: usize| i32::from_ne_bytes([bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]]);
            if int_at(SOI_KIND) == SOCKINFO_TCP && int_at(TCP_STATE) == TSI_S_LISTEN {
                ports.push(i64::from(u16::from_be(int_at(TCP_LOCAL_PORT) as u16)));
            }
        }
        ports
    }

    fn socket_fds(pid: libc::c_int) -> Vec<i32> {
        let entry = std::mem::size_of::<libc::proc_fdinfo>();
        let need = unsafe { libc::proc_pidinfo(pid, libc::PROC_PIDLISTFDS, 0, std::ptr::null_mut(), 0) };
        if need <= 0 {
            return Vec::new();
        }
        let mut fds: Vec<libc::proc_fdinfo> = vec![unsafe { std::mem::zeroed() }; need as usize / entry + 8];
        let got = unsafe {
            libc::proc_pidinfo(
                pid,
                libc::PROC_PIDLISTFDS,
                0,
                fds.as_mut_ptr().cast(),
                (fds.len() * entry) as libc::c_int,
            )
        };
        fds.truncate(got.max(0) as usize / entry);
        fds.into_iter()
            .filter(|f| f.proc_fdtype == PROX_FDTYPE_SOCKET)
            .map(|f| f.proc_fd)
            .collect()
    }
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;

    #[test]
    fn a_listening_socket_is_found_and_a_connected_one_is_not() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = i64::from(listener.local_addr().unwrap().port());
        let client = std::net::TcpStream::connect(listener.local_addr().unwrap()).unwrap();
        let client_port = i64::from(client.local_addr().unwrap().port());
        let ports = mac::listen_ports(i64::from(std::process::id()));
        assert!(ports.contains(&port), "{port} not in {ports:?}");
        assert!(!ports.contains(&client_port));
    }

    #[test]
    fn a_pane_owns_the_ports_of_the_processes_under_it() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = i64::from(listener.local_addr().unwrap().port());
        let parent = i64::from(unsafe { libc::getppid() });
        let panes = HashMap::from([(parent, "web".to_string())]);
        assert!(owned_listeners(&panes).contains(&("web".to_string(), port)));
        assert!(owned_listeners(&HashMap::new()).is_empty());
    }
}
