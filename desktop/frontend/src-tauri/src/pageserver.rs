//! Whether a server on this computer answers, asked before a Browser tab goes
//! to it: WebKit reports nothing for a page it couldn't reach, and leaves the
//! page before it, or a blank one, under the new address.
use std::io::{ErrorKind, Read};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr, TcpStream};
use std::time::Duration;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(1);
/// How long a tunnel to a connected computer may take to say that nothing
/// answers there. A server that does answer waits for a request.
const TUNNEL_TIMEOUT: Duration = Duration::from_millis(800);

/// True only when nothing is there for certain. `tunnelled` addresses reach
/// another computer through a port of this one, which always accepts.
#[tauri::command(async)]
pub fn local_server_down(url: String, tunnelled: bool) -> bool {
    let addrs = loopback_addrs(&url);
    !addrs.is_empty() && addrs.iter().all(|addr| refuses(addr, tunnelled))
}

/// The addresses on this computer `url` may be served at; none when it is
/// somewhere else.
fn loopback_addrs(url: &str) -> Vec<SocketAddr> {
    let Ok(url) = url.trim().parse::<tauri::Url>() else {
        return Vec::new();
    };
    let v4 = IpAddr::V4(Ipv4Addr::LOCALHOST);
    let v6 = IpAddr::V6(Ipv6Addr::LOCALHOST);
    let ips = match (url.scheme(), url.host_str()) {
        ("http" | "https", Some("localhost" | "0.0.0.0")) => vec![v4, v6],
        ("http" | "https", Some("127.0.0.1")) => vec![v4],
        ("http" | "https", Some("[::1]")) => vec![v6],
        _ => return Vec::new(),
    };
    let port = url.port_or_known_default().unwrap_or(80);
    ips.into_iter()
        .map(|ip| SocketAddr::new(ip, port))
        .collect()
}

fn refuses(addr: &SocketAddr, tunnelled: bool) -> bool {
    match TcpStream::connect_timeout(addr, CONNECT_TIMEOUT) {
        Ok(stream) => tunnelled && hangs_up(stream),
        Err(e) => matches!(
            e.kind(),
            ErrorKind::ConnectionRefused | ErrorKind::AddrNotAvailable
        ),
    }
}

fn hangs_up(mut stream: TcpStream) -> bool {
    let _ = stream.set_read_timeout(Some(TUNNEL_TIMEOUT));
    match stream.read(&mut [0u8; 1]) {
        Ok(read) => read == 0,
        Err(e) => e.kind() == ErrorKind::ConnectionReset,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    fn listener() -> (TcpListener, String) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        (listener, format!("http://localhost:{port}/orders"))
    }

    #[test]
    fn a_server_is_down_only_while_nothing_listens() {
        let (listener, url) = listener();
        assert!(!local_server_down(url.clone(), false));
        drop(listener);
        if cfg!(unix) {
            assert!(local_server_down(url, false));
        }
    }

    #[test]
    fn a_tunnel_that_hangs_up_reaches_no_server() {
        let (server, url) = listener();
        assert!(
            !local_server_down(url.clone(), true),
            "it waits for a request"
        );
        let hangs_up = std::thread::spawn(move || {
            for _ in 0..2 {
                drop(server.accept());
            }
        });
        assert!(local_server_down(url, true));
        hangs_up.join().unwrap();
    }

    #[test]
    fn only_addresses_on_this_computer_are_asked_about() {
        for url in [
            "https://example.com",
            "http://192.168.1.4:3000",
            "about:blank",
            "file:///tmp/index.html",
            "localhost",
        ] {
            assert!(loopback_addrs(url).is_empty(), "{url}");
        }
        let ports =
            |url: &str| -> Vec<u16> { loopback_addrs(url).iter().map(SocketAddr::port).collect() };
        assert_eq!(ports("http://localhost"), [80, 80]);
        assert_eq!(ports("https://127.0.0.1/a"), [443]);
        assert_eq!(ports("http://[::1]:3000"), [3000]);
    }
}
