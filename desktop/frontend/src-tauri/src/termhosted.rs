// A terminal the host (termhost.rs) runs, seen from the app as the pty, writer,
// reader and child pty.rs already drives: its stream connection carries the
// output in and the keys and resizes out, and the questions only the pty can
// answer go to the host. pty.rs treats it like any terminal of its own.
use crate::ipc::UnixStream;
use crate::termclient;
use crate::termproto::{
    parse_exit, pty_size, read_frame, resize_payload, write_frame, Request, EXIT, INPUT, MAX_FRAME,
    OUTPUT, RESIZE,
};
use portable_pty::{Child, ChildKiller, CommandBuilder, ExitStatus, MasterPty, PtySize};
use serde::{Deserialize, Serialize};
use std::io::{self, BufReader, Read, Write};
use std::sync::{Arc, Condvar, Mutex};

/// What the app needs to take a terminal back after a restart, kept by the host.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Meta {
    pub project: String,
    #[serde(default)]
    pub remote: bool,
    #[serde(default)]
    pub claude_account: Option<String>,
    #[serde(default)]
    pub codex_account: Option<String>,
    /// The quick terminal's shell, which ends with lpm (`PtySession::quick`).
    #[serde(default)]
    pub quick: bool,
}

/// The exit code a terminal reports when its host went away under it.
const LOST: u32 = 1;

#[derive(Debug, Default)]
struct Exit {
    code: Mutex<Option<u32>>,
    done: Condvar,
}

impl Exit {
    fn set(&self, code: u32) {
        let mut held = self.code.lock().unwrap();
        held.get_or_insert(code);
        self.done.notify_all();
    }
}

struct Link {
    #[cfg_attr(windows, allow(dead_code))]
    id: String,
    stream: Mutex<UnixStream>,
    size: Mutex<PtySize>,
}

impl Link {
    fn send(&self, kind: u8, payload: &[u8]) -> io::Result<()> {
        write_frame(&mut *self.stream.lock().unwrap(), kind, payload)
    }
}

pub struct Parts {
    pub master: Box<dyn MasterPty + Send>,
    pub writer: Box<dyn Write + Send>,
    pub reader: Box<dyn Read + Send>,
    pub child: Box<dyn Child + Send + Sync>,
    /// The stream offset the reader's first byte sits at.
    pub offset: u64,
}

/// Start `command` in the host, starting the host first if need be.
pub fn spawn(
    id: &str,
    meta: &Meta,
    command: CommandBuilder,
    cols: u16,
    rows: u16,
) -> Result<Parts, String> {
    termclient::ensure()?;
    let request = Request::Spawn {
        id: id.to_string(),
        meta: serde_json::to_value(meta).map_err(|e| e.to_string())?,
        command: crate::termproto::Command::of(&command),
        cols,
        rows,
    };
    connect(id, &request, cols, rows)
}

/// Stream a terminal the host already runs, from stream offset `from` or, with
/// None, from what it prints next.
pub fn open(id: &str, from: Option<u64>, cols: u16, rows: u16) -> Result<Parts, String> {
    let request = Request::Attach {
        id: id.to_string(),
        from,
    };
    connect(id, &request, cols, rows)
}

fn connect(id: &str, request: &Request, cols: u16, rows: u16) -> Result<Parts, String> {
    let (stream, reader, reply) = termclient::stream(request)?;
    let exit = Arc::new(Exit::default());
    let link = Arc::new(Link {
        id: id.to_string(),
        stream: Mutex::new(stream),
        size: Mutex::new(pty_size(cols, rows)),
    });
    Ok(Parts {
        master: Box::new(Master(link.clone())),
        writer: Box::new(Input(link)),
        reader: Box::new(Output {
            reader,
            pending: Vec::new(),
            pos: 0,
            exit: exit.clone(),
        }),
        child: Box::new(Hosted {
            id: id.to_string(),
            pid: reply.pid,
            exit,
        }),
        offset: reply.offset.unwrap_or(0),
    })
}

pub fn set_meta(id: &str, meta: &Meta) {
    if let Ok(meta) = serde_json::to_value(meta) {
        let _ = termclient::query(&Request::SetMeta {
            id: id.to_string(),
            meta,
        });
    }
}

/// Recent output to rebuild a screen from, ending at stream offset `upto`.
pub fn replay(id: &str, upto: u64, cap: usize) -> Option<String> {
    let request = Request::Replay {
        id: id.to_string(),
        upto,
        cap,
    };
    termclient::query(&request).ok()?.text
}

struct Master(Arc<Link>);

impl MasterPty for Master {
    fn resize(&self, size: PtySize) -> Result<(), anyhow::Error> {
        self.0.send(RESIZE, &resize_payload(size.cols, size.rows))?;
        *self.0.size.lock().unwrap() = size;
        Ok(())
    }

    fn get_size(&self) -> Result<PtySize, anyhow::Error> {
        Ok(*self.0.size.lock().unwrap())
    }

    fn try_clone_reader(&self) -> Result<Box<dyn Read + Send>, anyhow::Error> {
        Err(io::Error::other("a hosted terminal has one reader").into())
    }

    fn take_writer(&self) -> Result<Box<dyn Write + Send>, anyhow::Error> {
        Ok(Box::new(Input(self.0.clone())))
    }

    #[cfg(unix)]
    fn process_group_leader(&self) -> Option<libc::pid_t> {
        let reply = termclient::query(&Request::Foreground {
            id: self.0.id.clone(),
        });
        reply.ok()?.pid.and_then(|p| libc::pid_t::try_from(p).ok())
    }

    #[cfg(unix)]
    fn as_raw_fd(&self) -> Option<std::os::unix::io::RawFd> {
        None
    }

    #[cfg(unix)]
    fn tty_name(&self) -> Option<std::path::PathBuf> {
        None
    }
}

struct Input(Arc<Link>);

impl Write for Input {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        for chunk in buf.chunks(MAX_FRAME) {
            self.0.send(INPUT, chunk)?;
        }
        Ok(buf.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

struct Output {
    reader: BufReader<UnixStream>,
    pending: Vec<u8>,
    pos: usize,
    exit: Arc<Exit>,
}

impl Read for Output {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        while self.pos >= self.pending.len() {
            match read_frame(&mut self.reader) {
                Some((OUTPUT, payload)) => {
                    self.pending = payload;
                    self.pos = 0;
                }
                Some((EXIT, payload)) => {
                    self.exit.set(parse_exit(&payload));
                    return Ok(0);
                }
                Some(_) => {}
                None => {
                    self.exit.set(LOST);
                    return Ok(0);
                }
            }
        }
        let n = buf.len().min(self.pending.len() - self.pos);
        buf[..n].copy_from_slice(&self.pending[self.pos..self.pos + n]);
        self.pos += n;
        Ok(n)
    }
}

#[derive(Debug)]
struct Hosted {
    id: String,
    pid: Option<u32>,
    exit: Arc<Exit>,
}

#[derive(Debug)]
struct Killer(String);

impl ChildKiller for Killer {
    fn kill(&mut self) -> io::Result<()> {
        termclient::query(&Request::Kill { id: self.0.clone() })
            .map(drop)
            .map_err(io::Error::other)
    }

    fn clone_killer(&self) -> Box<dyn ChildKiller + Send + Sync> {
        Box::new(Killer(self.0.clone()))
    }
}

impl ChildKiller for Hosted {
    fn kill(&mut self) -> io::Result<()> {
        Killer(self.id.clone()).kill()
    }

    fn clone_killer(&self) -> Box<dyn ChildKiller + Send + Sync> {
        Box::new(Killer(self.id.clone()))
    }
}

impl Child for Hosted {
    fn try_wait(&mut self) -> io::Result<Option<ExitStatus>> {
        Ok(self
            .exit
            .code
            .lock()
            .unwrap()
            .map(ExitStatus::with_exit_code))
    }

    fn wait(&mut self) -> io::Result<ExitStatus> {
        let mut code = self.exit.code.lock().unwrap();
        loop {
            if let Some(code) = *code {
                return Ok(ExitStatus::with_exit_code(code));
            }
            code = self.exit.done.wait(code).unwrap();
        }
    }

    fn process_id(&self) -> Option<u32> {
        self.pid
    }

    #[cfg(windows)]
    fn as_raw_handle(&self) -> Option<std::os::windows::io::RawHandle> {
        None
    }
}
