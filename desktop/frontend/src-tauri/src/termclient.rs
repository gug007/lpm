// The app's side of the terminal host (termhost.rs): asking it things, and
// starting it when a terminal is about to open and none is running. Reads never
// start one, so a machine that never opens a terminal never runs a host.
use crate::ipc::UnixStream;
use crate::sessionproto::{read_line, write_line};
use crate::termproto::{Request, Response, TermInfo, OLDEST_HOST};
use std::io::{BufReader, BufWriter};
use std::time::{Duration, Instant};

const CONNECT_TIMEOUT: Duration = Duration::from_secs(2);
const REPLY_TIMEOUT: Duration = Duration::from_secs(10);

pub const NO_HOST: &str = "no terminal host";

fn connect() -> Option<UnixStream> {
    let stream = UnixStream::connect(crate::termhost::socket_path()).ok()?;
    let _ = stream.set_read_timeout(Some(REPLY_TIMEOUT));
    let _ = stream.set_write_timeout(Some(CONNECT_TIMEOUT));
    Some(stream)
}

fn exchange(
    stream: UnixStream,
    request: &Request,
) -> Result<(Response, BufReader<UnixStream>), String> {
    let read_half = stream
        .try_clone()
        .map_err(|e| format!("terminal host: {e}"))?;
    let mut writer = BufWriter::new(stream);
    let mut reader = BufReader::new(read_half);
    write_line(&mut writer, request).map_err(|e| format!("terminal host: {e}"))?;
    let reply = read_line::<_, Response>(&mut reader)
        .ok_or_else(|| "terminal host: no reply".to_string())?
        .into_result()?;
    Ok((reply, reader))
}

/// Ask a running host; `Err(NO_HOST)` when there is none.
pub fn query(request: &Request) -> Result<Response, String> {
    let stream = connect().ok_or_else(|| NO_HOST.to_string())?;
    exchange(stream, request).map(|(reply, _)| reply)
}

pub struct Host {
    pub protocol: u32,
    /// The lpm build it runs.
    pub version: String,
}

impl Host {
    /// Whether this app can drive it.
    pub fn drivable(&self) -> bool {
        self.protocol >= OLDEST_HOST
    }
}

/// The running host, whatever its protocol.
pub fn hello() -> Result<Host, String> {
    let reply = query(&Request::Hello)?;
    Ok(Host {
        protocol: reply.protocol.unwrap_or(0),
        version: reply.text.unwrap_or_default(),
    })
}

pub fn list() -> Result<Vec<TermInfo>, String> {
    query(&Request::List).map(|r| r.terminals)
}

/// Make sure a host is up, starting one if not. Tabs restored together all
/// ask at once; one of them starts it and the rest find it running.
pub fn ensure() -> Result<(), String> {
    // When a start last failed: the terminals opened soon after run in the app
    // rather than each waiting out a host that won't come up.
    static FAILED_AT: std::sync::Mutex<Option<Instant>> = std::sync::Mutex::new(None);
    const RETRY_AFTER: Duration = Duration::from_secs(30);
    if running()? {
        return Ok(());
    }
    let mut failed_at = FAILED_AT.lock().unwrap_or_else(|e| e.into_inner());
    if running()? {
        return Ok(());
    }
    if failed_at.is_some_and(|at| at.elapsed() < RETRY_AFTER) {
        return Err(NO_HOST.to_string());
    }
    let started = start().and_then(|()| {
        if running()? {
            Ok(())
        } else {
            Err(NO_HOST.to_string())
        }
    });
    *failed_at = started.is_err().then(Instant::now);
    started
}

/// Whether a host this app drives is up. One it can't drive holds the socket
/// until its own terminals end, and a second couldn't start beside it, so the
/// new terminal runs in the app instead.
fn running() -> Result<bool, String> {
    match hello() {
        Ok(host) if host.drivable() => Ok(true),
        Ok(_) => Err(OLD_HOST.to_string()),
        Err(_) => Ok(false),
    }
}

const OLD_HOST: &str = "terminal host: from a build this lpm can't drive";

/// Open a terminal's stream with `request`, an Attach or a Spawn. The reader
/// is already past the reply and holds any frames that came with it.
pub fn stream(request: &Request) -> Result<(UnixStream, BufReader<UnixStream>, Response), String> {
    let stream = connect().ok_or_else(|| NO_HOST.to_string())?;
    let writer = stream
        .try_clone()
        .map_err(|e| format!("terminal host: {e}"))?;
    let (reply, reader) = exchange(stream, request)?;
    let _ = reader.get_ref().set_read_timeout(None);
    let _ = writer.set_write_timeout(None);
    Ok((writer, reader, reply))
}

/// Tell the host to end its terminals and exit, and wait for it to be gone.
pub fn retire() {
    let _ = query(&Request::StopAll);
    let deadline = Instant::now() + Duration::from_secs(3);
    while crate::daemonize::held(&crate::termhost::lock_path()) && Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(25));
    }
}

#[cfg(not(test))]
fn start() -> Result<(), String> {
    const WHAT: &str = "the terminal host";
    let socket = crate::termhost::socket_path();
    #[cfg(not(target_os = "macos"))]
    crate::daemonlaunch::check_socket_length(&socket, WHAT)?;
    crate::daemonlaunch::start(crate::termhost::HOST_ARG, &socket, WHAT, connect).map(drop)
}

#[cfg(test)]
fn start() -> Result<(), String> {
    crate::termhost::serve_in_process();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_host_of_an_older_or_newer_protocol_is_driven_unless_older_than_the_oldest() {
        let host = |protocol| Host {
            protocol,
            version: String::new(),
        };
        assert!(host(OLDEST_HOST).drivable());
        assert!(host(crate::termproto::PROTOCOL + 1).drivable());
        assert!(!host(OLDEST_HOST - 1).drivable());
    }
}
