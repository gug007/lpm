//! A small HTTP server on 127.0.0.1 for what the app's own pages load from this
//! computer and can't, or mustn't, load from one of its schemes. Any program
//! here can reach the port, so what it serves is under a random token its
//! callers check (mediahttp.rs, htmlproto.rs), and a name a web page pointed at
//! this computer is turned away.
#![cfg_attr(windows, allow(dead_code))]

use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::time::Duration;

use tauri::http::{Response, StatusCode};

/// A request line and a few headers; anything longer isn't a page loading.
const MAX_HEAD: u64 = 16 * 1024;
const HEAD_WAIT: Duration = Duration::from_secs(30);

pub struct Asked {
    /// The address asked for, as sent: a path, percent-encoded.
    pub target: String,
    #[cfg_attr(not(target_os = "linux"), allow(dead_code))]
    pub range: Option<String>,
    /// HEAD: only what the answer would say of itself.
    pub head: bool,
}

/// Serve `answer` for the life of the app, on a port that comes back.
pub fn start(
    name: &str,
    answer: impl Fn(&Asked) -> Response<Vec<u8>> + Send + Sync + 'static,
) -> Result<u16, String> {
    let listener = TcpListener::bind(("127.0.0.1", 0)).map_err(|e| format!("{name}: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("{name}: {e}"))?
        .port();
    let answer = std::sync::Arc::new(answer);
    std::thread::Builder::new()
        .name(name.into())
        .spawn(move || {
            for mut stream in listener.incoming().flatten() {
                let answer = answer.clone();
                std::thread::spawn(move || {
                    let _ = stream.set_read_timeout(Some(HEAD_WAIT));
                    if let Some(asked) = read_head(&stream, port) {
                        let response = match &asked {
                            Ok(asked) => answer(asked),
                            Err(status) => empty(*status),
                        };
                        let head = asked.is_ok_and(|asked| asked.head);
                        let _ = write_response(&mut stream, &response, head);
                    }
                });
            }
        })
        .map_err(|e| format!("{name}: {e}"))?;
    Ok(port)
}

pub fn empty(status: StatusCode) -> Response<Vec<u8>> {
    let mut response = Response::new(Vec::new());
    *response.status_mut() = status;
    response
}

/// None when the connection ends before the request does.
fn read_head(stream: &TcpStream, port: u16) -> Option<Result<Asked, StatusCode>> {
    let mut reader = BufReader::new(stream.take(MAX_HEAD));
    let mut line = String::new();
    reader.read_line(&mut line).ok()?;
    let mut parts = line.split_whitespace();
    let (method, target) = (parts.next()?.to_string(), parts.next()?.to_string());
    let (mut range, mut host) = (None, String::new());
    loop {
        let mut header = String::new();
        if reader.read_line(&mut header).ok()? == 0 {
            return None;
        }
        let header = header.trim_end();
        if header.is_empty() {
            break;
        }
        if let Some((name, value)) = header.split_once(':') {
            match name.trim().to_ascii_lowercase().as_str() {
                "range" => range = Some(value.trim().to_string()),
                "host" => host = value.trim().to_string(),
                _ => {}
            }
        }
    }
    if host != format!("127.0.0.1:{port}") {
        return Some(Err(StatusCode::FORBIDDEN));
    }
    if method != "GET" && method != "HEAD" {
        return Some(Err(StatusCode::METHOD_NOT_ALLOWED));
    }
    Some(Ok(Asked {
        target,
        range,
        head: method == "HEAD",
    }))
}

fn write_response(
    stream: &mut TcpStream,
    response: &Response<Vec<u8>>,
    head: bool,
) -> std::io::Result<()> {
    let status = response.status();
    let mut out = format!(
        "HTTP/1.1 {} {}\r\n",
        status.as_u16(),
        status.canonical_reason().unwrap_or("")
    );
    for (name, value) in response.headers() {
        if let Ok(value) = value.to_str() {
            out.push_str(&format!("{name}: {value}\r\n"));
        }
    }
    if !response.headers().contains_key("content-length") {
        out.push_str(&format!("Content-Length: {}\r\n", response.body().len()));
    }
    out.push_str("Connection: close\r\n\r\n");
    stream.write_all(out.as_bytes())?;
    if !head {
        stream.write_all(response.body())?;
    }
    stream.flush()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn get(port: u16, request: &str) -> String {
        let mut stream = TcpStream::connect(("127.0.0.1", port)).unwrap();
        stream.write_all(request.as_bytes()).unwrap();
        let mut reply = String::new();
        stream.read_to_string(&mut reply).unwrap();
        reply
    }

    #[test]
    fn answers_this_computers_address_and_no_other_name() {
        let port = start("test", |asked| {
            let range = asked.range.clone().unwrap_or_default();
            Response::new(format!("{} {range}", asked.target).into_bytes())
        })
        .unwrap();
        let host = format!("Host: 127.0.0.1:{port}\r\n");
        let reply = get(
            port,
            &format!("GET /a%20b HTTP/1.1\r\n{host}Range: bytes=0-1\r\n\r\n"),
        );
        assert!(reply.starts_with("HTTP/1.1 200 OK"), "{reply}");
        assert!(reply.ends_with("/a%20b bytes=0-1"), "{reply}");
        let head = get(port, &format!("HEAD /a HTTP/1.1\r\n{host}\r\n"));
        assert!(head.contains("Content-Length: 3\r\n") && head.ends_with("\r\n\r\n"));
        let rebound = get(port, "GET /a HTTP/1.1\r\nHost: evil.example\r\n\r\n");
        assert!(rebound.starts_with("HTTP/1.1 403"), "{rebound}");
        let post = get(port, &format!("POST /a HTTP/1.1\r\n{host}\r\n"));
        assert!(post.starts_with("HTTP/1.1 405"), "{post}");
    }
}
