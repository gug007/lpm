// One terminal the host (termhost.rs) keeps: its pty, the program in it, and
// the recent output, numbered by stream offset so whoever attaches next can
// carry on from exactly where it left off.
//
// The pty is always read. With the app attached, its stream writer follows the
// output and the reader waits when it falls WINDOW behind, which holds the
// program back the way the app's own flow control always has; with nobody
// attached, output only goes into the ring, so a program keeps running at full
// speed while lpm is closed or restarting.
use crate::ipc::UnixStream;
use crate::ptyring::Ring;
use crate::termproto::pty_size;
use crate::termproto::{begin_frame, send_frame, write_frame, EXIT, OUTPUT};
use portable_pty::{CommandBuilder, MasterPty};
use std::io::{Read, Write};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex};

/// How far the app may fall behind before the program waits for it. Well inside
/// the ring, so nothing it hasn't read yet ever scrolls out.
const WINDOW: u64 = 256 * 1024;
/// The most output one frame carries.
const CHUNK: usize = 64 * 1024;
const READ_BUF: usize = 16 * 1024;

static NEXT_VIEWER: AtomicU64 = AtomicU64::new(1);

struct Out {
    ring: Ring,
    exit: Option<u32>,
    /// The attachment streaming this terminal; 0 when there is none.
    viewer: u64,
    /// The stream offset the attachment has been sent up to.
    cursor: u64,
}

pub struct Term {
    pub id: String,
    pub pid: Option<u32>,
    meta: Mutex<serde_json::Value>,
    size: Mutex<(u16, u16)>,
    // None only on Windows, once the program has exited and the pseudoconsole
    // was closed to give the reader its EOF.
    master: Mutex<Option<Box<dyn MasterPty + Send>>>,
    writer: Mutex<Box<dyn Write + Send>>,
    out: Mutex<Out>,
    moved: Condvar,
}

impl Term {
    pub fn spawn(
        id: String,
        meta: serde_json::Value,
        command: CommandBuilder,
        cols: u16,
        rows: u16,
    ) -> Result<Arc<Self>, String> {
        let crate::pty::Io {
            master,
            writer,
            reader,
            mut child,
            ..
        } = crate::pty::open_pty(command, cols, rows)?;
        let term = Arc::new(Self {
            id,
            pid: child.process_id(),
            meta: Mutex::new(meta),
            size: Mutex::new((cols, rows)),
            master: Mutex::new(Some(master)),
            writer: Mutex::new(writer),
            out: Mutex::new(Out {
                ring: Ring::default(),
                exit: None,
                viewer: 0,
                cursor: 0,
            }),
            moved: Condvar::new(),
        });
        #[cfg(windows)]
        if let Some(pid) = term.pid {
            let held = term.clone();
            crate::procwin::on_exit(pid, move || drop(held.master.lock().unwrap().take()));
        }
        let reading = term.clone();
        std::thread::spawn(move || {
            reading.read_loop(reader);
            let code = child.wait().map(|s| s.exit_code()).unwrap_or(1);
            reading.finish(code);
        });
        Ok(term)
    }

    fn read_loop(&self, mut reader: Box<dyn Read + Send>) {
        let mut buf = vec![0u8; READ_BUF];
        #[cfg(windows)]
        let mut handshake = crate::conptyreply::Handshake::default();
        loop {
            match reader.read(&mut buf) {
                Ok(0) | Err(_) => return,
                Ok(n) => {
                    #[cfg(windows)]
                    let bytes = &handshake.answer(&buf[..n], &self.writer)[..];
                    #[cfg(not(windows))]
                    let bytes = &buf[..n];
                    self.push(bytes);
                }
            }
        }
    }

    fn push(&self, bytes: &[u8]) {
        let mut out = self.out.lock().unwrap();
        out.ring.push_bytes(bytes);
        self.moved.notify_all();
        while out.viewer != 0 && out.ring.total().saturating_sub(out.cursor) > WINDOW {
            out = self.moved.wait(out).unwrap();
        }
    }

    fn finish(&self, code: u32) {
        let unwatched = {
            let mut out = self.out.lock().unwrap();
            out.exit = Some(code);
            self.moved.notify_all();
            out.viewer == 0
        };
        if unwatched {
            crate::termhost::forget(&self.id);
        }
    }

    pub fn unwatched(&self) -> bool {
        self.out.lock().unwrap().viewer == 0
    }

    pub fn exited(&self) -> bool {
        self.out.lock().unwrap().exit.is_some()
    }

    pub fn meta(&self) -> serde_json::Value {
        self.meta.lock().unwrap().clone()
    }

    pub fn set_meta(&self, meta: serde_json::Value) {
        *self.meta.lock().unwrap() = meta;
    }

    pub fn size(&self) -> (u16, u16) {
        *self.size.lock().unwrap()
    }

    pub fn write(&self, bytes: &[u8]) {
        let _ = self.writer.lock().unwrap().write_all(bytes);
    }

    pub fn resize(&self, cols: u16, rows: u16) {
        if cols == 0 || rows == 0 {
            return;
        }
        let master = self.master.lock().unwrap();
        let Some(master) = master.as_ref() else {
            return;
        };
        if master.resize(pty_size(cols, rows)).is_ok() {
            *self.size.lock().unwrap() = (cols, rows);
        }
    }

    pub fn foreground(&self) -> Option<u32> {
        #[cfg(unix)]
        {
            let master = self.master.lock().unwrap();
            let leader = master.as_ref()?.process_group_leader()?;
            u32::try_from(leader).ok()
        }
        #[cfg(windows)]
        None
    }

    /// Recent output to rebuild a screen from, ending at stream offset `upto`.
    pub fn replay(&self, upto: u64, cap: usize) -> String {
        let out = self.out.lock().unwrap();
        out.ring.seed_until(0, upto, cap)
    }

    /// Make a new attachment the one this terminal streams to, starting at
    /// stream offset `from` (or the newest byte). An earlier attachment stops.
    pub fn attach(&self, from: Option<u64>) -> (u64, u64) {
        let mut out = self.out.lock().unwrap();
        let viewer = NEXT_VIEWER.fetch_add(1, Ordering::SeqCst);
        let total = out.ring.total();
        out.cursor = from.map_or(total, |f| f.clamp(out.ring.start(), total));
        out.viewer = viewer;
        self.moved.notify_all();
        (viewer, out.cursor)
    }

    pub fn detach(&self, viewer: u64) {
        let mut out = self.out.lock().unwrap();
        if out.viewer == viewer {
            out.viewer = 0;
            self.moved.notify_all();
        }
    }

    /// Send the output to `sink` as it comes, until another attachment takes
    /// over, the app goes away, or the program ends.
    pub fn stream(self: &Arc<Self>, viewer: u64, mut sink: UnixStream) {
        let mut frame = Vec::new();
        loop {
            let (sent, exit) = {
                let mut out = self.out.lock().unwrap();
                loop {
                    if out.viewer != viewer {
                        drop(out);
                        let _ = sink.shutdown(std::net::Shutdown::Both);
                        return;
                    }
                    if out.cursor < out.ring.total() || out.exit.is_some() {
                        break;
                    }
                    out = self.moved.wait(out).unwrap();
                }
                out.cursor = out.cursor.max(out.ring.start());
                begin_frame(&mut frame, OUTPUT);
                let sent = out.ring.copy_since(out.cursor, CHUNK, &mut frame);
                let exit = if sent == 0 { out.exit } else { None };
                (sent, exit)
            };
            if let Some(code) = exit {
                let _ = write_frame(&mut sink, EXIT, &code.to_be_bytes());
                self.detach(viewer);
                crate::termhost::forget(&self.id);
                return;
            }
            if send_frame(&mut sink, &mut frame).is_err() {
                self.detach(viewer);
                let _ = sink.shutdown(std::net::Shutdown::Both);
                crate::termhost::forget(&self.id);
                return;
            }
            let mut out = self.out.lock().unwrap();
            if out.viewer == viewer {
                out.cursor += sent as u64;
                self.moved.notify_all();
            }
        }
    }
}
