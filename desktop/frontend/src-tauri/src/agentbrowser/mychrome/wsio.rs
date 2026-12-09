// A WebSocket on a TcpStream that the caller's thread reads and a thread of its
// own writes, so events go out while a read waits, with nothing polling.

use std::io::{self, Read, Write};
use std::net::{Shutdown, TcpStream};
use std::sync::mpsc;
use std::time::Duration;
use tungstenite::protocol::{Role, WebSocketConfig};
use tungstenite::{Message, WebSocket};

/// Screenshots and page captures come back as one message.
const LARGEST_MESSAGE: usize = 512 << 20;

pub enum Frame {
    Text(String),
    Close,
}

pub type Out = mpsc::Sender<Frame>;

/// The socket's read side. Pong and close replies tungstenite makes here go
/// nowhere, so the writer thread is the only one writing to the socket.
pub struct ReadHalf(TcpStream);

impl Read for ReadHalf {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        self.0.read(buf)
    }
}

impl Write for ReadHalf {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        Ok(buf.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

pub struct Reader(WebSocket<ReadHalf>);

impl Reader {
    /// The next text message, or None once the peer is gone.
    pub fn next(&mut self) -> Option<String> {
        loop {
            match self.0.read() {
                Ok(Message::Text(text)) => return Some(text.as_str().to_owned()),
                Ok(Message::Close(_)) | Err(_) => return None,
                Ok(_) => {}
            }
        }
    }

    pub fn wait_at_most(&self, limit: Option<Duration>) {
        let _ = self.0.get_ref().0.set_read_timeout(limit);
    }
}

/// Answer the upgrade request in `head` and start the writer.
pub fn accept(mut stream: TcpStream, head: &str) -> io::Result<(Reader, Out)> {
    let key = super::super::gateway::header(head, "sec-websocket-key")
        .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidData, "not a WebSocket request"))?;
    let accept = tungstenite::handshake::derive_accept_key(key.as_bytes());
    write!(
        stream,
        "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {accept}\r\n\r\n"
    )?;
    stream.set_read_timeout(None)?;
    let _ = stream.set_nodelay(true);
    let config = WebSocketConfig::default()
        .max_message_size(Some(LARGEST_MESSAGE))
        .max_frame_size(Some(LARGEST_MESSAGE));
    let reader =
        WebSocket::from_raw_socket(ReadHalf(stream.try_clone()?), Role::Server, Some(config));
    let writer = WebSocket::from_raw_socket(stream, Role::Server, Some(config));
    let (out, frames) = mpsc::channel();
    std::thread::spawn(move || write_until_closed(writer, frames));
    Ok((Reader(reader), out))
}

fn write_until_closed(mut ws: WebSocket<TcpStream>, frames: mpsc::Receiver<Frame>) {
    while let Ok(Frame::Text(text)) = frames.recv() {
        if ws.send(Message::text(text)).is_err() {
            break;
        }
    }
    let _ = ws.close(None);
    let _ = ws.flush();
    let _ = ws.get_ref().shutdown(Shutdown::Both);
}
