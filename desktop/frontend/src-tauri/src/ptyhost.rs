// The terminals of pty.rs that the terminal host runs (termhost.rs): opening
// one there or in the app, taking one back after a restart, and replaying what
// a pane missed onto its fresh screen.
use super::*;

/// A terminal's pty, writer, reader and program: its own, or the host's.
pub(crate) struct Io {
    pub(crate) master: Box<dyn MasterPty + Send>,
    pub(crate) writer: Box<dyn Write + Send>,
    pub(crate) reader: Box<dyn Read + Send>,
    pub(crate) child: Box<dyn Child + Send + Sync>,
    hosted: bool,
    offset: u64,
}

/// `command` in a pty of its own: one the app runs itself, or the terminal
/// host runs for it.
pub(crate) fn open_pty(command: CommandBuilder, cols: u16, rows: u16) -> Result<Io, String> {
    let pair = crate::conptyhost::pty_system()
        .openpty(crate::termproto::pty_size(cols, rows))
        .map_err(|e| e.to_string())?;
    let child = pair
        .slave
        .spawn_command(command)
        .map_err(|e| e.to_string())?;
    drop(pair.slave); // close slave in parent so EOF propagates on child exit
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;
    let reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
    Ok(Io {
        master: pair.master,
        writer,
        reader,
        child,
        hosted: false,
        offset: 0,
    })
}

impl Io {
    pub(super) fn local(builder: CommandBuilder) -> Result<Self, String> {
        open_pty(builder, 80, 24)
    }

    pub(super) fn from_hosted(parts: crate::termhosted::Parts) -> Self {
        Self {
            master: parts.master,
            writer: parts.writer,
            reader: parts.reader,
            child: parts.child,
            hosted: true,
            offset: parts.offset,
        }
    }
}

pub(super) struct Terminal {
    pub(super) id: String,
    pub(super) project: String,
    pub(super) ssh: Option<config::SshSettings>,
    pub(super) claude_account: Option<String>,
    pub(super) codex_account: Option<String>,
    pub(super) cols: u16,
    pub(super) rows: u16,
    pub(super) shown: bool,
    /// What its shell has said so far about the commands typed into it.
    pub(super) marks: crate::cmdmarks::Scanner,
    pub(super) sign_in: crate::sshsignin::Watch,
    pub(super) quick: bool,
}

/// Register a session and start its I/O threads.
pub(super) fn register(app: &AppHandle, state: &PtyState, t: Terminal, io: Io) -> Arc<PtySession> {
    let is_remote = t.ssh.is_some();
    let (feed, rx) = sync_channel::<Feed>(8);
    let sess = Arc::new(PtySession {
        id: t.id.clone(),
        remote: is_remote,
        ssh: t.ssh,
        declared: if is_remote {
            config::declared_service_ports(&t.project)
        } else {
            HashSet::new()
        },
        project_name: RwLock::new(t.project),
        claude_account: t.claude_account,
        codex_account: t.codex_account,
        writer: Mutex::new(io.writer),
        master: Mutex::new(Some(io.master)),
        child: Mutex::new(io.child),
        flow: Mutex::new(FlowState {
            unacked: 0,
            paused: false,
        }),
        resume: Condvar::new(),
        closed: RwLock::new(false),
        cols: AtomicU16::new(t.cols),
        rows: AtomicU16::new(t.rows),
        last_output: AtomicI64::new(0),
        recent_output: Mutex::new(std::collections::VecDeque::with_capacity(RECENT_OUTPUTS)),
        command_marks: Mutex::new(t.marks),
        sign_in: Mutex::new(t.sign_in),
        hosted: io.hosted,
        quick: AtomicBool::new(t.quick),
        shown: AtomicBool::new(t.shown),
        opening: Mutex::new(crate::ptyopening::Opening::new(t.shown)),
        feed,
    });
    state.sessions.lock().unwrap().insert(t.id, sess.clone());
    #[cfg(windows)]
    close_on_exit(&sess);
    spawn_io_threads(
        app.clone(),
        sess.clone(),
        state.sessions.clone(),
        io.reader,
        rx,
        io.offset,
    );
    sess
}

/// Take back a terminal the host kept running while lpm was away. Its output
/// reaches the windows once a pane asks for it (`show_terminal`), replayed.
pub(crate) fn adopt_hosted(
    app: &AppHandle,
    state: &PtyState,
    info: &crate::termproto::TermInfo,
    meta: crate::termhosted::Meta,
    ssh: Option<config::SshSettings>,
) -> Result<(), String> {
    if session_exists(state, &info.id) {
        return Ok(());
    }
    let parts = crate::termhosted::open(&info.id, None, info.cols, info.rows)?;
    let mut marks = crate::cmdmarks::Scanner::default();
    if crate::remote::records_output(app) {
        let seed =
            crate::termhosted::replay(&info.id, parts.offset, REPLAY_CAP).unwrap_or_default();
        seed_viewers(
            app,
            &info.id,
            &meta.project,
            &seed,
            (info.cols, info.rows),
        );
        if ssh.is_none() {
            marks.feed(&seed);
            crate::termrun::adopted(&info.id, &marks);
        }
    }
    if let Some(serial) = info
        .id
        .rsplit('-')
        .next()
        .and_then(|n| n.parse::<u64>().ok())
    {
        state.counter.fetch_max(serial, Ordering::SeqCst);
    }
    let terminal = Terminal {
        id: info.id.clone(),
        project: meta.project,
        ssh,
        claude_account: meta.claude_account,
        codex_account: meta.codex_account,
        cols: info.cols,
        rows: info.rows,
        shown: false,
        marks,
        sign_in: crate::sshsignin::Watch::over(),
        quick: false,
    };
    register(app, state, terminal, Io::from_hosted(parts));
    Ok(())
}

/// Phones and peer Macs replay a terminal from their own record of its output,
/// which a restarted app starts empty: it begins with the host's replay instead,
/// ahead of anything live, as the reader hasn't started.
fn seed_viewers(app: &AppHandle, id: &str, project: &str, seed: &str, size: (u16, u16)) {
    if seed.is_empty() {
        return;
    }
    crate::remote::tee_output(app, id, project, seed, size);
    crate::peer::tee_output(app, id, project, seed);
}

/// Replay a terminal onto a pane's fresh screen and show it from there on. One
/// already showing starts its flow count over, and its first pane is sent what it
/// wrote before that. False for one not running, which sends nothing.
pub(crate) fn show_terminal(state: &PtyState, id: &str) -> bool {
    let Some(sess) = session(state, id) else {
        return false;
    };
    if sess.shown.load(Ordering::Acquire) {
        return sess.feed.send(Feed::Heard).is_ok();
    }
    sess.feed.send(Feed::Replay).is_ok()
}

/// Hold a terminal's output back from the windows until a pane asks for it
/// replayed: the screen a reloaded window had for it is gone.
pub(crate) fn hide_terminal(state: &PtyState, id: &str) {
    if let Some(sess) = session(state, id) {
        hide(&sess);
    }
}

/// `hide_terminal` for every terminal as the main window reloads, but those of a
/// project another window still shows: their output keeps going there, and only
/// its count starts over, as the main window may have been the one acking it.
pub(crate) fn hide_main_terminals(state: &PtyState, shown_elsewhere: impl Fn(&str) -> bool) {
    let sessions: Vec<_> = state.sessions.lock().unwrap().values().cloned().collect();
    for sess in sessions {
        if shown_elsewhere(&sess.project()) {
            release_flow(&sess);
        } else {
            hide(&sess);
        }
    }
}

fn hide(sess: &PtySession) {
    sess.shown.store(false, Ordering::Release);
    sess.opening.lock().unwrap().take();
    release_flow(sess);
}

/// A screen that is gone acks nothing it was sent: the count starts over, and
/// output held back for it moves again.
pub(super) fn release_flow(sess: &PtySession) {
    let mut f = sess.flow.lock().unwrap();
    f.unacked = 0;
    f.paused = false;
    sess.resume.notify_one();
}

/// A pane hears the terminal from here on. What it wrote before is sent again, or
/// nothing when an earlier pane had it: the pane waits to be told either way.
pub(super) fn heard(app: &AppHandle, sess: &Arc<PtySession>) {
    release_flow(sess);
    let text = sess.opening.lock().unwrap().take();
    add_unacked(sess, text.chars().count() as i64);
    let _ = app.emit(&format!("pty-opening-{}", sess.id), &text);
}

/// Whether terminal `id` goes on running once the app has quit.
pub(crate) fn is_hosted(state: &PtyState, id: &str) -> bool {
    session(state, id).is_some_and(|s| s.outlives_app())
}

/// The quick terminal's shell becomes a tab's, which ends when the tab does. True
/// when the host can replay all it wrote onto the tab's screen; its output is then
/// held back until that screen asks.
pub(crate) fn keep_quick(state: &PtyState, id: &str) -> Result<bool, String> {
    let sess = session(state, id).ok_or("That terminal isn't running.")?;
    sess.quick.store(false, Ordering::Relaxed);
    if sess.hosted {
        hide(&sess);
    }
    Ok(sess.hosted)
}

pub(super) fn host_meta(sess: &PtySession) -> crate::termhosted::Meta {
    crate::termhosted::Meta {
        project: sess.project(),
        remote: sess.remote,
        claude_account: sess.claude_account.clone(),
        codex_account: sess.codex_account.clone(),
        quick: sess.quick.load(Ordering::Relaxed),
    }
}

/// Rebuild a window's fresh screen for a terminal the app took back from the
/// host, from the host's record of its output up to `upto`, then show it the
/// output live, its flow count started over.
pub(super) fn replay(app: &AppHandle, sess: &Arc<PtySession>, upto: u64) {
    let text = if sess.hosted {
        crate::termhosted::replay(&sess.id, upto, REPLAY_CAP).unwrap_or_default()
    } else {
        String::new()
    };
    release_flow(sess);
    add_unacked(sess, text.chars().count() as i64);
    let _ = app.emit(&format!("pty-replay-{}", sess.id), &text);
    sess.shown.store(true, Ordering::Release);
    if sess.hosted {
        nudge_repaint(app, sess);
    }
}

/// A replay only approximates the screen a full-screen program thinks it owns,
/// and nothing makes it redraw while its size stays the same: a row more for a
/// moment does, unless the window resized it in the meantime.
fn nudge_repaint(app: &AppHandle, sess: &Arc<PtySession>) {
    let (cols, rows) = (
        sess.cols.load(Ordering::Relaxed),
        sess.rows.load(Ordering::Relaxed),
    );
    let Some(grown) = rows.checked_add(1).filter(|_| cols > 0 && rows > 0) else {
        return;
    };
    if remote_resize(app, &sess.id, cols, grown).is_err() {
        return;
    }
    let (app, id) = (app.clone(), sess.id.clone());
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(80));
        if remote_dims(&app.state::<PtyState>(), &id) == Some((cols, grown)) {
            let _ = remote_resize(&app, &id, cols, rows);
        }
    });
}
