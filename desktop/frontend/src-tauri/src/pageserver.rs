//! Whether a server on this computer answers, asked before a Browser tab goes
//! to it: WebKit reports nothing for a page it couldn't reach, and leaves the
//! page before it, or a blank one, under the new address.
use std::io::{ErrorKind, Read};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr, TcpStream};
use std::sync::mpsc;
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
    !addrs.is_empty() && all_refuse(addrs, tunnelled)
}

/// Asked all at once: a server on one address answers for the page without
/// waiting out the timeout of another.
fn all_refuse(addrs: Vec<SocketAddr>, tunnelled: bool) -> bool {
    let (tx, rx) = mpsc::channel();
    for addr in addrs {
        let tx = tx.clone();
        std::thread::spawn(move || tx.send(refuses(&addr, tunnelled)));
    }
    drop(tx);
    rx.iter().all(|down| down)
}

/// The addresses on this computer `url` may be served at; none when it is
/// somewhere else.
fn loopback_addrs(url: &str) -> Vec<SocketAddr> {
    let Ok(url) = url.trim().parse::<tauri::Url>() else {
        return Vec::new();
    };
    let v4 = IpAddr::V4(Ipv4Addr::LOCALHOST);
    let v6 = IpAddr::V6(Ipv6Addr::LOCALHOST);
    let ips = match (url.scheme(), url.host_str().unwrap_or_default()) {
        ("http" | "https", "localhost" | "0.0.0.0" | "[::]") => vec![v4, v6],
        ("http" | "https", "[::1]") => vec![v6],
        ("http" | "https", host) if host.ends_with(".localhost") => vec![v4, v6],
        ("http" | "https", host) => match host.parse::<Ipv4Addr>() {
            Ok(ip) if ip.is_loopback() => vec![IpAddr::V4(ip)],
            _ => return Vec::new(),
        },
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
        Err(e) => match e.kind() {
            ErrorKind::ConnectionRefused | ErrorKind::AddrNotAvailable => true,
            // Windows keeps trying a closed port of its own for 2 seconds
            // before it says so. One that is listened on answers at once.
            ErrorKind::TimedOut => cfg!(windows),
            _ => false,
        },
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

    // Port 1 where nothing is to answer, as in `readyprobe`: a port a listener just
    // let go of can keep accepting for a moment.
    #[test]
    fn a_server_is_down_only_while_nothing_listens() {
        let (_listener, url) = listener();
        assert!(!local_server_down(url, false));
        assert!(local_server_down("http://localhost:1/orders".into(), false));
    }

    #[test]
    fn a_server_on_one_address_is_enough() {
        let (server, _) = listener();
        let up = server.local_addr().unwrap();
        let down = SocketAddr::from((Ipv4Addr::LOCALHOST, 1));
        assert!(!all_refuse(vec![down, up], false));
        assert!(!all_refuse(vec![up, down], false));
        assert!(all_refuse(vec![down], false));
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
            "http://localhost.example.com:3000",
            "http://notlocalhost:3000",
        ] {
            assert!(loopback_addrs(url).is_empty(), "{url}");
        }
        let ports =
            |url: &str| -> Vec<u16> { loopback_addrs(url).iter().map(SocketAddr::port).collect() };
        assert_eq!(ports("http://localhost"), [80, 80]);
        assert_eq!(ports("https://127.0.0.1/a"), [443]);
        assert_eq!(ports("http://[::1]:3000"), [3000]);
        assert_eq!(ports("http://acme.localhost:3000/a"), [3000, 3000]);
        assert_eq!(
            loopback_addrs("http://127.0.0.2:3000"),
            [SocketAddr::from((Ipv4Addr::new(127, 0, 0, 2), 3000))]
        );
    }
}
