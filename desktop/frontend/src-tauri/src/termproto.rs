// What the app and the terminal host (termhost.rs) say to each other.
//
// Requests are JSON lines, one reply each, as with the session daemon. A host
// outlives the app that started it, updates included, so an app routinely talks
// to a host from an older build: ops and fields are only ever added, never
// changed, and an op the host doesn't know gets an error reply rather than a
// hang-up.
//
// `Attach` turns its connection into the terminal's stream: from then on both
// sides send binary frames, a kind byte and a big-endian u32 length ahead of the
// payload, so output crosses without being re-encoded.
use portable_pty::CommandBuilder;
use serde::{Deserialize, Serialize};
use std::ffi::OsString;
use std::io::{self, Read, Write};

pub const PROTOCOL: u32 = 1;

/// The oldest host this app still drives. Raising PROTOCOL for an op or field
/// added leaves this be: an older host answers this app with what it knows. It
/// rises only for a change an older host can't take, and a host older than it
/// is left to finish the terminals it runs and retire.
pub const OLDEST_HOST: u32 = 1;

/// Host to app: output bytes, in stream order.
pub const OUTPUT: u8 = b'o';
/// Host to app: the program ended, with its exit code as a big-endian u32.
pub const EXIT: u8 = b'x';
/// App to host: bytes to type.
pub const INPUT: u8 = b'i';
/// App to host: a new size, cols then rows, big-endian u16s.
pub const RESIZE: u8 = b'r';

/// The largest frame either side sends or accepts.
pub const MAX_FRAME: usize = 1024 * 1024;

#[derive(Serialize, Deserialize, Debug)]
#[serde(tag = "op", rename_all = "snake_case")]
pub enum Request {
    Hello,
    /// Start `command` in a new terminal called `id`, and stream it from its
    /// first byte as `Attach` does. `meta` is the app's to read back when it
    /// adopts the terminal after a restart; the host never looks inside it.
    Spawn {
        id: String,
        meta: serde_json::Value,
        command: Command,
        cols: u16,
        rows: u16,
    },
    List,
    /// Stream the terminal from stream offset `from`, or from its newest byte.
    Attach {
        id: String,
        from: Option<u64>,
    },
    /// Recent output to rebuild a screen from, ending at stream offset `upto`.
    Replay {
        id: String,
        upto: u64,
        cap: usize,
    },
    /// The process group holding the terminal, where there is one.
    Foreground {
        id: String,
    },
    SetMeta {
        id: String,
        meta: serde_json::Value,
    },
    Kill {
        id: String,
    },
    /// End every terminal's process tree and exit.
    StopAll,
}

/// A program to start, exactly as the app built it: its whole environment
/// travels with it, so it runs as it would have in the app.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct Command {
    pub argv: Vec<OsString>,
    pub env: Vec<(String, String)>,
    pub cwd: Option<OsString>,
}

impl Command {
    pub fn of(builder: &CommandBuilder) -> Self {
        Self {
            argv: builder.get_argv().clone(),
            env: builder
                .iter_full_env_as_str()
                .map(|(k, v)| (k.to_string(), v.to_string()))
                .collect(),
            cwd: builder.get_cwd().cloned(),
        }
    }

    pub fn builder(&self) -> CommandBuilder {
        let mut builder = CommandBuilder::from_argv(self.argv.clone());
        builder.env_clear();
        for (key, value) in &self.env {
            builder.env(key, value);
        }
        if let Some(cwd) = &self.cwd {
            builder.cwd(cwd);
        }
        builder
    }
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct TermInfo {
    pub id: String,
    pub meta: serde_json::Value,
    pub pid: Option<u32>,
    pub cols: u16,
    pub rows: u16,
}

#[derive(Serialize, Deserialize, Debug, Default)]
pub struct Response {
    pub ok: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub protocol: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pid: Option<u32>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub terminals: Vec<TermInfo>,
    /// The stream offset an attach starts at.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub offset: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
}

impl Response {
    pub fn ok() -> Self {
        Self {
            ok: true,
            ..Self::default()
        }
    }

    pub fn error(message: impl Into<String>) -> Self {
        Self {
            ok: false,
            error: Some(message.into()),
            ..Self::default()
        }
    }

    pub fn into_result(self) -> Result<Self, String> {
        if self.ok {
            Ok(self)
        } else {
            Err(self
                .error
                .unwrap_or_else(|| "terminal host: request failed".into()))
        }
    }
}

pub fn write_frame(w: &mut impl Write, kind: u8, payload: &[u8]) -> io::Result<()> {
    let mut frame = Vec::with_capacity(5 + payload.len());
    begin_frame(&mut frame, kind);
    frame.extend_from_slice(payload);
    send_frame(w, &mut frame)
}

/// Start a frame of `kind` in `frame`, for its payload to be appended in place.
pub fn begin_frame(frame: &mut Vec<u8>, kind: u8) {
    frame.clear();
    frame.push(kind);
    frame.extend_from_slice(&[0; 4]);
}

/// Send a frame `begin_frame` started, its payload since appended.
pub fn send_frame(w: &mut impl Write, frame: &mut [u8]) -> io::Result<()> {
    let len = (frame.len() - 5) as u32;
    frame[1..5].copy_from_slice(&len.to_be_bytes());
    w.write_all(frame)?;
    w.flush()
}

/// The next frame, or None at the end of the stream or on a frame no sender
/// would make.
pub fn read_frame(r: &mut impl Read) -> Option<(u8, Vec<u8>)> {
    let mut head = [0u8; 5];
    r.read_exact(&mut head).ok()?;
    let len = u32::from_be_bytes([head[1], head[2], head[3], head[4]]) as usize;
    if len > MAX_FRAME {
        return None;
    }
    let mut payload = vec![0u8; len];
    r.read_exact(&mut payload).ok()?;
    Some((head[0], payload))
}

pub fn pty_size(cols: u16, rows: u16) -> portable_pty::PtySize {
    portable_pty::PtySize {
        rows,
        cols,
        pixel_width: 0,
        pixel_height: 0,
    }
}

pub fn resize_payload(cols: u16, rows: u16) -> [u8; 4] {
    let [c0, c1] = cols.to_be_bytes();
    let [r0, r1] = rows.to_be_bytes();
    [c0, c1, r0, r1]
}

pub fn parse_resize(payload: &[u8]) -> Option<(u16, u16)> {
    let [c0, c1, r0, r1] = <[u8; 4]>::try_from(payload).ok()?;
    Some((u16::from_be_bytes([c0, c1]), u16::from_be_bytes([r0, r1])))
}

pub fn parse_exit(payload: &[u8]) -> u32 {
    <[u8; 4]>::try_from(payload).map_or(1, u32::from_be_bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn frames_cross_intact_and_in_order() {
        let mut wire = Vec::new();
        write_frame(&mut wire, OUTPUT, b"hello").unwrap();
        write_frame(&mut wire, RESIZE, &resize_payload(120, 40)).unwrap();
        write_frame(&mut wire, EXIT, &7u32.to_be_bytes()).unwrap();
        let mut r = wire.as_slice();
        assert_eq!(read_frame(&mut r), Some((OUTPUT, b"hello".to_vec())));
        let (kind, size) = read_frame(&mut r).unwrap();
        assert_eq!((kind, parse_resize(&size)), (RESIZE, Some((120, 40))));
        let (kind, code) = read_frame(&mut r).unwrap();
        assert_eq!((kind, parse_exit(&code)), (EXIT, 7));
        assert_eq!(read_frame(&mut r), None);
    }

    #[test]
    fn a_command_crosses_with_its_whole_environment() {
        let mut built = CommandBuilder::new("/bin/zsh");
        built.arg("-l");
        built.env_clear();
        built.env("LPM_PANE_ID", "app-17");
        built.env("PATH", "/usr/bin");
        built.cwd("/tmp/project dir");
        let wire = serde_json::to_string(&Command::of(&built)).unwrap();
        let back = serde_json::from_str::<Command>(&wire).unwrap().builder();
        assert_eq!(back.get_argv(), built.get_argv());
        assert_eq!(back.get_cwd(), built.get_cwd());
        let env = |b: &CommandBuilder| {
            let mut all: Vec<(String, String)> = b
                .iter_full_env_as_str()
                .map(|(k, v)| (k.into(), v.into()))
                .collect();
            all.sort();
            all
        };
        assert_eq!(env(&back), env(&built));
    }

    #[test]
    fn an_oversized_frame_ends_the_stream() {
        let mut wire = vec![OUTPUT];
        wire.extend_from_slice(&((MAX_FRAME as u32) + 1).to_be_bytes());
        assert_eq!(read_frame(&mut wire.as_slice()), None);
    }

    #[test]
    fn an_op_from_a_newer_app_does_not_parse_as_a_known_one() {
        assert!(serde_json::from_str::<Request>(r#"{"op":"teleport"}"#).is_err());
        let known: Request =
            serde_json::from_str(r#"{"op":"attach","id":"a-1","from":null}"#).unwrap();
        assert!(matches!(known, Request::Attach { from: None, .. }));
    }
}
