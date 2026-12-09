// The terminal host: a small process of its own that holds the app's terminal
// tabs, so the agents and programs in them keep running while lpm quits,
// restarts or updates, and the next lpm picks them back up with their
// scrollback.
//
// It is this binary under HOST_ARG, detached the way the session daemon is
// (daemonize.rs, daemonlaunch.rs), on a socket of its own: services move to a
// new build by shutting their daemon down (servicesbuild.rs), which must never
// take running agents with it. A host from an older build keeps serving the
// terminals it has; once it holds none and nobody is connected, it retires, and
// the next terminal starts a host of the current build.
use crate::daemonize;
use crate::ipc::UnixStream;
use crate::sessionproto::{read_text, write_line};
use crate::termhostterm::Term;
use crate::termproto::{
    parse_resize, read_frame, Request, Response, TermInfo, INPUT, PROTOCOL, RESIZE,
};
use std::collections::HashMap;
use std::io::{BufReader, BufWriter};
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, OnceLock};

pub const HOST_ARG: &str = "--terminal-host";

pub fn socket_path() -> PathBuf {
    #[cfg(test)]
    {
        std::env::temp_dir().join(format!("lpm-test-terms-{}.sock", std::process::id()))
    }
    #[cfg(not(test))]
    {
        let name = if cfg!(debug_assertions) {
            "lpm-dev-terms.sock"
        } else {
            "lpm-terms.sock"
        };
        crate::config::lpm_dir().join(name)
    }
}

pub fn lock_path() -> PathBuf {
    socket_path().with_extension("lock")
}

fn terms() -> &'static Mutex<HashMap<String, Arc<Term>>> {
    static TERMS: OnceLock<Mutex<HashMap<String, Arc<Term>>>> = OnceLock::new();
    TERMS.get_or_init(Mutex::default)
}

fn find(id: &str) -> Option<Arc<Term>> {
    terms().lock().unwrap().get(id).cloned()
}

/// Drop a terminal whose program has ended, once nobody is left to tell.
pub(crate) fn forget(id: &str) {
    let mut map = terms().lock().unwrap();
    if map.get(id).is_some_and(|t| t.exited() && t.unwatched()) {
        map.remove(id);
    }
}

/// The umask lpm runs with, for the terminals. Detaching narrows the host's own
/// to 077 for its socket, which every shell would otherwise pass on to the
/// files it and its agents make.
#[cfg(unix)]
static UMASK: OnceLock<libc::mode_t> = OnceLock::new();

/// Note the umask this process was started with. Reading it means setting it,
/// so this runs while nothing else does.
#[cfg(unix)]
fn keep_umask() {
    let mask = unsafe { libc::umask(0o077) };
    unsafe { libc::umask(mask) };
    let _ = UMASK.set(mask);
}

static CONNECTED: AtomicUsize = AtomicUsize::new(0);

struct Connected;

impl Connected {
    fn new() -> Self {
        CONNECTED.fetch_add(1, Ordering::SeqCst);
        Connected
    }
}

impl Drop for Connected {
    fn drop(&mut self) {
        CONNECTED.fetch_sub(1, Ordering::SeqCst);
    }
}

fn with_term(id: &str, answer: impl FnOnce(&Term) -> Response) -> Response {
    find(id).map_or_else(
        || Response::error(format!("no terminal {id}")),
        |term| answer(&term),
    )
}

fn info(term: &Term) -> TermInfo {
    let (cols, rows) = term.size();
    TermInfo {
        id: term.id.clone(),
        meta: term.meta(),
        pid: term.pid,
        cols,
        rows,
    }
}

fn handle(request: Request) -> Response {
    match request {
        Request::Hello => Response {
            protocol: Some(PROTOCOL),
            text: Some(crate::updates::current_version()),
            ..Response::ok()
        },
        Request::List => {
            let mut terminals: Vec<TermInfo> = terms()
                .lock()
                .unwrap()
                .values()
                .filter(|t| !t.exited())
                .map(|t| info(t))
                .collect();
            terminals.sort_by(|a, b| a.id.cmp(&b.id));
            Response {
                terminals,
                ..Response::ok()
            }
        }
        Request::Replay { id, upto, cap } => with_term(&id, |term| Response {
            text: Some(term.replay(upto, cap)),
            ..Response::ok()
        }),
        Request::Foreground { id } => with_term(&id, |term| Response {
            pid: term.foreground(),
            ..Response::ok()
        }),
        Request::SetMeta { id, meta } => with_term(&id, |term| {
            term.set_meta(meta);
            Response::ok()
        }),
        Request::Kill { id } => {
            if let Some(pid) = find(&id).and_then(|t| t.pid) {
                crate::proctree::kill_tree_async(pid as i32);
            }
            Response::ok()
        }
        Request::StopAll => {
            stop_all();
            Response::ok()
        }
        Request::Spawn { .. } | Request::Attach { .. } => {
            Response::error("a stream takes its own connection")
        }
    }
}

/// Start a terminal, attached from its first byte to the connection that
/// asked before anything can forget it, so even a program that ends at once is
/// seen ending.
fn spawn(
    id: &str,
    meta: serde_json::Value,
    command: &crate::termproto::Command,
    cols: u16,
    rows: u16,
) -> Result<(Arc<Term>, u64, u64), String> {
    let mut map = terms().lock().unwrap();
    if map.contains_key(id) {
        return Err(format!("terminal {id} already exists"));
    }
    #[cfg_attr(not(unix), allow(unused_mut))]
    let mut builder = command.builder();
    #[cfg(unix)]
    builder.umask(UMASK.get().copied());
    let term = Term::spawn(id.to_string(), meta, builder, cols.max(1), rows.max(1))?;
    let (viewer, offset) = term.attach(Some(0));
    map.insert(id.to_string(), term.clone());
    Ok((term, viewer, offset))
}

fn stop_all() {
    let roots: Vec<i32> = terms()
        .lock()
        .unwrap()
        .values()
        .filter(|t| !t.exited())
        .filter_map(|t| t.pid.map(|p| p as i32))
        .collect();
    crate::proctree::kill_pids(&crate::proctree::trees(&roots));
}

fn serve(stream: UnixStream) {
    let _connected = Connected::new();
    let Ok(write_half) = stream.try_clone() else {
        return;
    };
    let mut reader = BufReader::new(stream);
    let mut writer = BufWriter::new(write_half);
    while let Some(line) = read_text(&mut reader) {
        let request = serde_json::from_str::<Request>(line.trim());
        let stop = matches!(request, Ok(Request::StopAll));
        let reply = match request {
            Ok(Request::Attach { id, from }) => return attach(&id, from, reader, writer),
            Ok(Request::Spawn {
                id,
                meta,
                command,
                cols,
                rows,
            }) => match spawn(&id, meta, &command, cols, rows) {
                Ok((term, viewer, offset)) => {
                    return run_stream(term, viewer, offset, reader, writer)
                }
                Err(e) => Response::error(e),
            },
            Ok(request) => handle(request),
            Err(_) => Response::error("unknown request"),
        };
        if write_line(&mut writer, &reply).is_err() {
            return;
        }
        if stop {
            retire();
        }
    }
}

/// Turn the connection into `id`'s stream: output out on its own thread,
/// input and resizes in on this one.
fn attach(
    id: &str,
    from: Option<u64>,
    reader: BufReader<UnixStream>,
    mut writer: BufWriter<UnixStream>,
) {
    let Some(term) = find(id) else {
        let _ = write_line(&mut writer, &Response::error(format!("no terminal {id}")));
        return;
    };
    let (viewer, offset) = term.attach(from);
    run_stream(term, viewer, offset, reader, writer);
}

fn run_stream(
    term: Arc<Term>,
    viewer: u64,
    offset: u64,
    mut reader: BufReader<UnixStream>,
    writer: BufWriter<UnixStream>,
) {
    let reply = Response {
        offset: Some(offset),
        pid: term.pid,
        ..Response::ok()
    };
    let Ok(mut sink) = writer.into_inner() else {
        return term.detach(viewer);
    };
    if write_line(&mut sink, &reply).is_err() {
        return term.detach(viewer);
    }
    let streaming = term.clone();
    std::thread::spawn(move || streaming.stream(viewer, sink));
    while let Some((kind, payload)) = read_frame(&mut reader) {
        match kind {
            INPUT => term.write(&payload),
            RESIZE => {
                if let Some((cols, rows)) = parse_resize(&payload) {
                    term.resize(cols, rows);
                }
            }
            _ => {}
        }
    }
    term.detach(viewer);
}

fn retire() {
    #[cfg(not(test))]
    {
        let _ = std::fs::remove_file(socket_path());
        std::process::exit(0);
    }
}

/// The host's entry point, reached from main.rs before any of the app starts.
/// It retires once it has held no terminals, with nobody connected, for a
/// little while: long enough that closing the last tab and opening another
/// doesn't pay for a fresh process.
pub fn run() -> ! {
    #[cfg(unix)]
    keep_umask();
    daemonize::detach();
    let _crash_reports = crate::crashreport::init("daemon");
    let (_lock, listener) = daemonize::listen(&socket_path(), &lock_path());
    daemonize::exit_when_idle(socket_path(), || {
        terms().lock().unwrap().is_empty() && CONNECTED.load(Ordering::SeqCst) == 0
    });
    daemonize::accept(listener, serve);
    std::process::exit(0);
}

/// Serve the host inside the test process, on a socket named for this pid.
#[cfg(test)]
pub fn serve_in_process() {
    use std::sync::Once;
    static ONCE: Once = Once::new();
    ONCE.call_once(|| {
        let path = socket_path();
        let _ = std::fs::remove_file(&path);
        let listener = crate::ipc::UnixListener::bind(&path).expect("bind test terminal socket");
        std::thread::spawn(move || daemonize::accept(listener, serve));
    });
}

#[cfg(all(test, unix))]
#[path = "termhost_tests.rs"]
mod tests;
