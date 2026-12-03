// One service pane: a shell on a pty, plus the screen its output draws.
//
// A pane is a REPL, not a spawned command. lpm types a shell line into it and
// can type another one later — that is what makes "stop this service, then
// start it again in the same pane" work, and it is the contract stop/restart in
// services.rs is written against. So the shell outlives every service it runs,
// and only tearing the pane down ends it. A shell that exits on its own (a
// service line ending in `exit`) leaves its pane and screen behind, marked
// ended, until a new line or a teardown replaces it.
use crate::sessionproto::PaneSpec;
use crate::termgrid::{Grid, HISTORY_LIMIT};
use crate::termvt::Parser;
use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use std::io::{Read, Write};
use std::path::Path;
use std::sync::{Arc, Mutex};

/// tmux opened lpm's detached sessions at 200x50 rather than the default 80x24,
/// and every service log the UI renders has been wrapped at column 200 ever
/// since — `capture-pane -J` then re-joins it. Keeping the geometry keeps the
/// captures identical.
const COLS: u16 = 200;
const ROWS: u16 = 50;

/// A command line has to be typed into a shell one byte at a time; past this it
/// is not a command but a payload that would sit in the pty buffer with nothing
/// on the far side draining it. tmux refused the same input at its exec
/// boundary, so callers already handle the error.
const MAX_COMMAND: usize = 1024 * 1024;

/// What pressing Return types. A Unix tty takes either byte; ConPTY reads its
/// input as keystrokes, and Return is the carriage return a terminal sends.
const ENTER: &[u8] = if cfg!(windows) { b"\r" } else { b"\n" };

/// What the pane's shell last reported about the line lpm typed into it
/// (panehook.rs). A shell that reports nothing stays `Starting` for good.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Job {
    /// Before the shell's first prompt: the line typed at open runs after it.
    Starting,
    Running,
    /// Interrupted by a stop; the prompt that follows leaves the pane idle.
    Stopping,
    Idle,
    Exited(i32),
}

impl Job {
    fn at_prompt(self, status: i32) -> Job {
        match self {
            Job::Starting => Job::Running,
            Job::Running => Job::Exited(status),
            Job::Stopping => Job::Idle,
            other => other,
        }
    }
}

struct Life {
    job: Job,
    started: i64,
    shell_gone: bool,
    shell_code: Option<i32>,
}

pub struct Pane {
    pub id: String,
    pub service: String,
    pub pid: i32,
    /// Where the shell started, for the shell that replaces it once it exits.
    pub dir: String,
    life: Mutex<Life>,
    grid: Mutex<Grid>,
    // None only on Windows, once the shell has exited: ConPTY keeps its output
    // pipe open until the pseudoconsole is closed, so the reader would never
    // see the EOF that reaps the pane.
    master: Mutex<Option<Box<dyn MasterPty + Send>>>,
    writer: Mutex<Box<dyn Write + Send>>,
    child: Mutex<Box<dyn Child + Send + Sync>>,
}

impl Pane {
    /// Open a pane and type its command into it.
    pub fn open(id: String, spec: &PaneSpec) -> Result<Arc<Pane>, String> {
        let pair = native_pty_system()
            .openpty(PtySize {
                rows: ROWS,
                cols: COLS,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| format!("open pty: {e}"))?;

        let shell = crate::sys::require_login_shell()?;
        let mut builder = CommandBuilder::new(&shell);
        // A login shell, because tmux ran panes as login shells too (an empty
        // default-command means "login shell from default-shell") — dropping it
        // would silently take nvm/rbenv/asdf off PATH for every service.
        for arg in crate::shellpath::login_args() {
            builder.arg(arg);
        }
        builder.cwd(spawn_dir(&spec.dir));
        // Same locale guard the app's own terminals get: a Finder-launched .app
        // inherits no LANG/LC_*, and a shell that decides it is not UTF-8 puts
        // mojibake into the screen model this pane's logs are read from.
        if cfg!(unix) && crate::pty::env_lacks_locale(std::env::vars()) {
            builder.env("LC_CTYPE", "UTF-8");
        }
        for (k, v) in std::env::vars() {
            builder.env(k, v);
        }
        // The daemon can descend from a shell inside someone's tmux; these panes
        // are not tmux panes, and a leaked TMUX changes how TUIs behave.
        builder.env_remove("TMUX");
        builder.env_remove("TMUX_PANE");
        builder.env("TERM", "xterm-256color");
        // MSYS's login profile otherwise starts every shell in $HOME.
        #[cfg(windows)]
        builder.env("CHERE_INVOKING", "1");
        crate::panehook::apply(&mut builder, &shell);

        let child = pair
            .slave
            .spawn_command(builder)
            .map_err(|e| format!("spawn shell: {e}"))?;
        drop(pair.slave); // the child owns it now; holding it would defer EOF
        let pid = child.process_id().unwrap_or_default() as i32;
        let reader = pair
            .master
            .try_clone_reader()
            .map_err(|e| format!("pty reader: {e}"))?;
        let writer = pair
            .master
            .take_writer()
            .map_err(|e| format!("pty writer: {e}"))?;

        let pane = Arc::new(Pane {
            id,
            service: spec.service.clone(),
            pid,
            dir: spec.dir.clone(),
            life: Mutex::new(Life {
                job: if spec.command.is_empty() {
                    Job::Idle
                } else {
                    Job::Starting
                },
                started: 0,
                shell_gone: false,
                shell_code: None,
            }),
            grid: Mutex::new(Grid::new(COLS as usize, ROWS as usize)),
            master: Mutex::new(Some(pair.master)),
            writer: Mutex::new(writer),
            child: Mutex::new(child),
        });
        #[cfg(windows)]
        if pid > 0 {
            let held = pane.clone();
            crate::procwin::on_exit(pid as u32, move || {
                let master = held.master.lock().unwrap().take();
                drop(master);
            });
        }
        pane.clone().read_loop(reader);
        if !spec.command.is_empty() {
            if let Err(error) = pane.send(&spec.command) {
                // The reader thread holds a clone of this Arc, so returning here
                // without ending the shell would keep the pane — its pty, its
                // process, its fds — alive with nothing left holding a handle to
                // it. Closing makes the reader see EOF, reap the child and let
                // its clone go.
                pane.close();
                return Err(error);
            }
        }
        Ok(pane)
    }

    /// Drain the pty into the pane's screen until the shell exits, then reap the
    /// child so it never lingers as a zombie.
    fn read_loop(self: Arc<Self>, mut reader: Box<dyn Read + Send>) {
        std::thread::spawn(move || {
            let mut parser = Parser::default();
            let mut buf = vec![0u8; 16 * 1024];
            #[cfg(windows)]
            let mut handshake = crate::conptyreply::Handshake::default();
            loop {
                match reader.read(&mut buf) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => {
                        #[cfg(windows)]
                        let bytes = &handshake.answer(&buf[..n], &self.writer)[..];
                        #[cfg(not(windows))]
                        let bytes = &buf[..n];
                        parser.feed(bytes, &mut self.grid.lock().unwrap());
                        for status in parser.take_prompts() {
                            let mut life = self.life.lock().unwrap();
                            life.job = life.job.at_prompt(status);
                        }
                    }
                }
            }
            let status = self.child.lock().unwrap().wait();
            let mut life = self.life.lock().unwrap();
            life.shell_gone = true;
            life.shell_code = status.ok().map(|s| s.exit_code() as i32);
        });
    }

    /// Whether the pane's shell is still there. Once it has gone its pid may
    /// already name some other process, so nothing signals or walks it.
    pub fn alive(&self) -> bool {
        !self.life.lock().unwrap().shell_gone
    }

    /// Whether the service in this pane has ended, the status it ended with
    /// (None for a stop, or a shell that went without one), and when it started.
    pub fn outcome(&self) -> (bool, Option<i32>, i64) {
        let life = self.life.lock().unwrap();
        let (ended, code) = match life.job {
            _ if life.shell_gone => (true, life.shell_code),
            Job::Exited(code) => (true, Some(code)),
            Job::Idle => (true, None),
            _ => (false, None),
        };
        (ended, code, life.started)
    }

    /// Type a line into the shell. Always literal: tmux's `send-keys` without
    /// `-l` resolved its argument as a key NAME first, so a service whose
    /// command happened to be `Enter` or `Escape` was sent as that keypress.
    pub fn send(&self, line: &str) -> Result<(), String> {
        if line.len() > MAX_COMMAND {
            return Err(format!(
                "command is too long to run in a pane ({} bytes)",
                line.len()
            ));
        }
        self.grid.lock().unwrap().mark_anchor(line);
        let mut writer = self.writer.lock().unwrap();
        writer
            .write_all(line.as_bytes())
            .and_then(|_| writer.write_all(ENTER))
            .and_then(|_| writer.flush())
            .map_err(|e| format!("write to pane {}: {e}", self.id))?;
        let mut life = self.life.lock().unwrap();
        if life.job != Job::Starting {
            life.job = Job::Running;
        }
        life.started = crate::status::now_millis();
        Ok(())
    }

    /// Interrupt whatever the pane is running and clear it, leaving the shell
    /// to take the next command.
    ///
    /// tmux typed a literal ^C and let the tty line discipline deliver SIGINT
    /// to the foreground process group. Signalling that group ourselves is the
    /// same delivery with one hazard removed: a ^C that lands in the window
    /// before the shell has installed its own handler kills the shell outright,
    /// and the shell is the one thing in a pane that must survive a stop.
    ///
    /// Windows has no process groups to signal, so it types the ^C after all:
    /// ConPTY turns it into a console Ctrl+C for the pane's job, and bash at
    /// its prompt (interactive, see `shellpath::login_args`) shrugs it off.
    pub fn interrupt(&self) -> Result<(), String> {
        {
            let mut life = self.life.lock().unwrap();
            if life.shell_gone {
                return Ok(());
            }
            if life.job == Job::Running {
                life.job = Job::Stopping;
            }
        }
        #[cfg(unix)]
        self.signal_foreground(libc::SIGINT);
        #[cfg(windows)]
        self.type_ctrl_c()?;
        let mut grid = self.grid.lock().unwrap();
        grid.reset();
        grid.clear_history();
        Ok(())
    }

    /// Type a ^C into the pane, leaving its screen as it is.
    #[cfg(windows)]
    pub fn type_ctrl_c(&self) -> Result<(), String> {
        let mut writer = self.writer.lock().unwrap();
        writer
            .write_all(b"\x03")
            .and_then(|_| writer.flush())
            .map_err(|e| format!("interrupt pane {}: {e}", self.id))
    }

    /// Signal the pane's foreground job, never the pane's shell. Normally the
    /// tty names it: an interactive shell puts each job in its own process
    /// group and hands that group the terminal. A shell running without job
    /// control leaves its job in its own group, so there the only way to reach
    /// the job without hitting the shell is to signal its descendants.
    #[cfg(unix)]
    fn signal_foreground(&self, signal: i32) {
        let foreground = self
            .master
            .lock()
            .unwrap()
            .as_ref()
            .and_then(|m| m.process_group_leader())
            .filter(|pgid| *pgid > 1 && *pgid != self.pid);
        if let Some(pgid) = foreground {
            unsafe { libc::killpg(pgid, signal) };
            return;
        }
        for pid in crate::proctree::trees(&[self.pid])
            .into_iter()
            .filter(|pid| *pid != self.pid && *pid > 1)
        {
            unsafe {
                libc::kill(-pid, signal); // a descendant that leads its own group
                libc::kill(pid, signal);
            }
        }
    }

    pub fn capture(&self, history: usize) -> String {
        self.grid
            .lock()
            .unwrap()
            .capture(history.min(HISTORY_LIMIT))
    }

    pub fn title(&self) -> String {
        self.grid.lock().unwrap().title.clone()
    }

    /// The pid of whatever currently has the pty's foreground process group —
    /// the job whose name and cwd `lpm project` shows as the pane's. Falls back
    /// to the shell when nothing is in the foreground.
    #[cfg(unix)]
    pub fn foreground_pid(&self) -> i32 {
        self.master
            .lock()
            .unwrap()
            .as_ref()
            .and_then(|m| m.process_group_leader())
            .filter(|p| *p > 0)
            .unwrap_or(self.pid)
    }

    #[cfg(windows)]
    pub fn foreground_pid(&self) -> i32 {
        if self.pid <= 0 {
            return self.pid;
        }
        crate::shellprompt::foreground_now(self.pid as u32) as i32
    }

    /// Close the pty. The caller reaps the process tree, snapshotting every
    /// pane's descendants BEFORE any of them is closed — once a shell dies its
    /// children reparent away and drop out of the walk.
    pub fn close(&self) {
        let _ = self.child.lock().unwrap().kill();
    }
}

/// A shell will not start in a directory that does not exist. tmux fell back to
/// "." in that case and let the `cd` inside the pane command be the real
/// working-directory decision; so do we.
fn spawn_dir(dir: &str) -> String {
    if !dir.is_empty() && Path::new(dir).is_dir() {
        dir.to_string()
    } else {
        ".".to_string()
    }
}

#[cfg(all(test, unix))]
#[path = "sessionpane_tests.rs"]
mod tests;
