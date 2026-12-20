// Who is at the other end of a connection to one of lpm's loopback ports. Every
// account on the computer can reach 127.0.0.1, and a TCP connection, unlike a
// Unix socket, doesn't say whose it is, so lpm looks the socket up: in its own
// processes' sockets on macOS, /proc/net/tcp on Linux and the TCP table on
// Windows. An end it can't place counts as another account's.

use std::net::{SocketAddr, TcpStream};

/// Whether the program that connected belongs to the account lpm runs as.
pub fn same_account(stream: &TcpStream) -> bool {
    let (Ok(peer), Ok(here)) = (stream.peer_addr(), stream.local_addr()) else {
        return false;
    };
    loopback(peer) && loopback(here) && owned(stream, peer.port(), here.port())
}

fn loopback(addr: SocketAddr) -> bool {
    addr.ip().to_canonical().is_loopback()
}

#[cfg(target_os = "macos")]
fn owned(_stream: &TcpStream, peer: u16, here: u16) -> bool {
    crate::portowners::own_connection(peer, here)
}

#[cfg(all(unix, not(target_os = "macos")))]
fn owned(_stream: &TcpStream, peer: u16, here: u16) -> bool {
    let me = unsafe { libc::geteuid() };
    ["/proc/net/tcp", "/proc/net/tcp6"]
        .iter()
        .filter_map(|table| std::fs::read_to_string(table).ok())
        .find_map(|table| owner_in(&table, peer, here))
        .is_some_and(|uid| uid == me || uid == 0)
}

/// The account of the loopback socket going from port `peer` to port `here`. A
/// socket its program already closed is listed as root's, so root's counts only
/// while the connection is open.
#[cfg(any(all(unix, not(target_os = "macos")), test))]
fn owner_in(table: &str, peer: u16, here: u16) -> Option<u32> {
    const OPEN: &str = "01";
    table.lines().skip(1).find_map(|row| {
        let mut columns = row.split_whitespace().skip(1);
        let (from, to, state) = (columns.next()?, columns.next()?, columns.next()?);
        let uid: u32 = columns.nth(3)?.parse().ok()?;
        let ends = endpoint(from)? == peer && endpoint(to)? == here;
        (ends && (uid != 0 || state == OPEN)).then_some(uid)
    })
}

/// The port of a loopback `address:port` as /proc/net/tcp writes it, or of an
/// IPv4 loopback address inside an IPv6 one.
#[cfg(any(all(unix, not(target_os = "macos")), test))]
fn endpoint(text: &str) -> Option<u16> {
    const MAPPED: &str = "0000000000000000FFFF0000";
    let (address, port) = text.split_once(':')?;
    let v4 = address.strip_prefix(MAPPED).unwrap_or(address);
    let address = u32::from_str_radix(v4, 16).ok()?.to_le_bytes();
    (address[0] == 127)
        .then(|| u16::from_str_radix(port, 16).ok())
        .flatten()
}

#[cfg(windows)]
fn owned(stream: &TcpStream, _peer: u16, _here: u16) -> bool {
    use windows_sys::Win32::System::Threading::GetCurrentProcessId;
    let Some(owner) = crate::statusrelay::peer_owner_pid(stream) else {
        return false;
    };
    let me = unsafe { GetCurrentProcessId() };
    owner == me || account(owner).is_some_and(|theirs| account(me) == Some(theirs))
}

/// The account `pid` runs as, as the bytes of its SID; None for a process lpm
/// may not look at, which is another account's or an administrator's.
#[cfg(windows)]
fn account(pid: u32) -> Option<Vec<u8>> {
    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
    use windows_sys::Win32::Security::{
        GetLengthSid, GetTokenInformation, TokenUser, TOKEN_QUERY, TOKEN_USER,
    };
    use windows_sys::Win32::System::Threading::{
        OpenProcess, OpenProcessToken, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    struct Closes(HANDLE);
    impl Drop for Closes {
        fn drop(&mut self) {
            unsafe { CloseHandle(self.0) };
        }
    }
    unsafe {
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if process.is_null() {
            return None;
        }
        let process = Closes(process);
        let mut token: HANDLE = std::ptr::null_mut();
        if OpenProcessToken(process.0, TOKEN_QUERY, &mut token) == 0 {
            return None;
        }
        let token = Closes(token);
        let mut size = 0u32;
        GetTokenInformation(token.0, TokenUser, std::ptr::null_mut(), 0, &mut size);
        if size == 0 {
            return None;
        }
        let mut buf = vec![0u64; (size as usize).div_ceil(8)];
        if GetTokenInformation(token.0, TokenUser, buf.as_mut_ptr().cast(), size, &mut size) == 0 {
            return None;
        }
        let sid = (*(buf.as_ptr() as *const TOKEN_USER)).User.Sid;
        let length = GetLengthSid(sid) as usize;
        Some(std::slice::from_raw_parts(sid as *const u8, length).to_vec())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    #[test]
    fn a_connection_from_this_account_is_known() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let _client = TcpStream::connect(listener.local_addr().unwrap()).unwrap();
        let (accepted, _) = listener.accept().unwrap();
        assert!(same_account(&accepted));
    }

    #[cfg(unix)]
    #[test]
    fn a_connection_from_another_program_of_this_account_is_known() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let mut other = crate::osproc::command("bash")
            .args([
                "-c",
                &format!("exec 3<>/dev/tcp/127.0.0.1/{port}; sleep 30"),
            ])
            .spawn()
            .unwrap();
        let (accepted, _) = listener.accept().unwrap();
        let known = same_account(&accepted);
        let _ = other.kill();
        let _ = other.wait();
        assert!(known);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn a_connection_whose_program_is_gone_is_nobodys() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let client = TcpStream::connect(listener.local_addr().unwrap()).unwrap();
        let (accepted, _) = listener.accept().unwrap();
        drop(client);
        assert!(!same_account(&accepted));
    }

    const TABLE: &str = "  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode
   0: 0100007F:1F90 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 111 1
   1: 0100007F:C000 0100007F:1F90 01 00000000:00000000 00:00000000 00000000  1001        0 222 1
   2: 0100007F:C001 0100007F:1F90 05 00000000:00000000 00:00000000 00000000     0        0 0 1
   3: 0100007F:C002 0100007F:1F90 01 00000000:00000000 00:00000000 00000000     0        0 333 1
   4: 0500A8C0:C003 0100A8C0:1F90 01 00000000:00000000 00:00000000 00000000  1000        0 444 1
";

    #[test]
    fn reads_whose_socket_it_is_from_the_linux_table() {
        assert_eq!(owner_in(TABLE, 0xC000, 0x1F90), Some(1001));
        assert_eq!(owner_in(TABLE, 0xC002, 0x1F90), Some(0));
        assert_eq!(
            owner_in(TABLE, 0xC001, 0x1F90),
            None,
            "a closed socket listed as root's is nobody's"
        );
        assert_eq!(
            owner_in(TABLE, 0xC003, 0x1F90),
            None,
            "the same ports on another address are another connection"
        );
        assert_eq!(owner_in(TABLE, 0x1F90, 0xC000), None);
    }

    #[test]
    fn reads_an_ipv4_connection_made_with_an_ipv6_socket() {
        let table = "  sl  local_address                         remote_address                        st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode
   0: 0000000000000000FFFF00000100007F:C000 0000000000000000FFFF00000100007F:1F90 01 00000000:00000000 00:00000000 00000000  1001        0 222 1
";
        assert_eq!(owner_in(table, 0xC000, 0x1F90), Some(1001));
    }
}
