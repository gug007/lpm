// Mobile remote-control server.
//
// A phone (the lpm mobile app) pairs with this Mac and gets a live, co-
// interactive mirror of the desktop's terminals plus project start/stop and
// status — the detached-window experience over the network. All execution stays
// on the Mac; the phone is a display/input client, exactly like the SSH clients
// and companion apps (Happy, Omnara) already on the App Store.
//
// Design mirrors socketsrv.rs: a fire-and-forget std::thread server (no tokio),
// one blocking WebSocket per connection. It is intentionally self-contained on
// the Rust side and never touches the frontend event bus for the core flow:
//   - terminal output is teed at pty::flush() into a bounded per-terminal ring
//     (so a joining phone is seeded with recent scrollback and a phone that was
//     away resumes from where it left off, no owner-window round-trip and no
//     dependency on the main window being open),
//   - input/resize call the pty::remote_* accessors,
//   - project control calls the existing services commands,
//   - status/projects changes are forwarded from the Rust event bus (app.listen
//     receives the Rust-emitted `status-changed` / `projects-changed` events),
//     with an explicit request/response pull as a fallback.
//
// Security posture: a per-device bearer token established by a single-use
// pairing code (shown as a QR on the Phone screen); token hashes are stored in
// ~/.lpm/remote.json (0600). Current clients speak wss:// (see remotetls.rs):
// each connection is wrapped in a rustls server session presenting a persisted,
// self-signed leaf (ECDSA P-256, CN "lpm") before the WebSocket handshake. The
// phone pins the leaf's SHA-256 on first pair/auth (TOFU); the pairing QR carries
// that fingerprint (`f=`) so a QR pair can verify the leaf up front. As a
// transitional measure the acceptor also accepts legacy plaintext ws:// clients
// (the pre-TLS mobile app still on the App Store), chosen per connection by
// sniffing the first byte; that branch can be dropped once the pinned app ships.
// When enabled the server binds every interface (0.0.0.0) so a paired phone can
// reach it over the LAN or tailnet.
use crate::linkwatch::{nothing_yet, InboundWatch, Pace, Woke, WAKE};
use crate::remotepresence::Route;
use crate::remotestore::{
    config_status, is_dev_instance, load_config, refresh_devices, try_refresh_devices, update,
    Device, RemoteConfig, StoreError,
};
use crate::rt::AppHandle;
use crate::status::{StatusEntry, StatusStore, STATUS_DONE, STATUS_ERROR, STATUS_WAITING};
use crate::sys::MACHINE;
use crate::{config, pty, services};
use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use base64::Engine as _;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet, VecDeque};
use std::io::{self, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::mpsc::{self, SyncSender, TryRecvError, TrySendError};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{Emitter, Listener, Manager, State};
use tungstenite::{accept_with_config, Error as WsError, Message, WebSocket};

mod agent_mode;
mod agent_screen;
mod agent_status;
mod alert_details;
mod alerted;
pub(crate) mod answer;
mod answer_length;
pub(crate) mod answer_video;
mod ask_alert;
pub(crate) mod ask_banner;
mod asked;
pub(crate) mod away;
mod chat_model;
mod chat_size;
pub(crate) mod check_log;
mod ci_push;
mod commit_parts;
mod branches;
mod conflicts;
mod conversation;
mod copy_scripts;
mod copy_work;
mod dialog;
mod dictation;
mod disk_free;
mod disk_push;
mod drafts;
mod duplicate;
mod env_secrets;
mod file_write;
mod generate;
mod git_pictures;
mod history_input;
mod icon_count;
mod issue_start;
mod issues;
mod job_pause;
mod job_skip;
mod mail_preview;
mod last_turn;
mod limit_ways;
mod listener;
mod live;
mod mac_alert;
mod mail_push;
mod mcp_text;
mod mentions;
mod merged_copies;
mod message_enter;
mod new_folder;
mod notify_levels;
mod one_answer;
mod open_tab;
mod own_answer;
mod paused;
pub(crate) mod peer_ask;
mod phone_jobs;
pub(crate) mod power;
mod pr_review;
mod pr_threads;
mod push_detail;
mod push_fit;
pub(crate) mod queued;
mod recap_push;
mod relay;
pub(crate) mod relayed;
mod reminders;
mod remove_copy;
mod review;
mod rewind;
mod screen;
mod shells_turn;
mod signin;
mod spent_code;
mod ssh_check;
mod stop_agent;
mod take_back;
mod tab_account;
mod tab_menu;
mod tab_share;
pub(crate) mod tabs;
mod talk;
pub(crate) mod tell_when;
mod todo_note;
mod todo_result;
mod todos;
mod typed_answer;
mod uncover;
mod undo_turn;
mod unfinished_sync;
mod withdraw;

pub(crate) use asked::Asked;
pub(crate) use ci_push::{push_branch_ci_alert, push_ci_result};
pub(crate) use dialog::{asked_on_screen, asks_anew, asks_on_screen, sandbox_asks, sees_screens};
pub(crate) use disk_push::{push_disk_cleaned, push_disk_low};
pub(crate) use generate::push_generate_request;
pub(crate) use mac_alert::send_all as send_mac_alert;
pub(crate) use mail_push::push_mail_stopped;
pub(crate) use message_enter::{press as press_message_enter, press_for_guest, SEND_NOW};
pub(crate) use open_tab::{remote_open_on_phone, remote_tab_phones};
pub(crate) use paused::push_pause_notice;
pub(crate) use recap_push::send_weekly_recap;
pub(crate) use reminders::push_limit_reminder;
pub(crate) use signin::{push_signin_done, push_signin_request};
pub(crate) use tab_share::{phones_answer as phones_answer_shares, push_knock as push_share_knock};

// One phone connection's transport. The acceptor handles both this build's
// TLS-wrapped clients (remotetls.rs) and, transitionally, the plaintext clients
// of the pre-TLS mobile app — picked per connection by sniffing the first byte.
// Everything above the stream (WebSocket handshake, Origin refusal, auth, frames)
// is identical on both; a single concrete type keeps `WebSocket<T>` monomorphic.
pub(crate) enum RemoteStream {
    Plain(TcpStream),
    Tls(Box<rustls::StreamOwned<rustls::ServerConnection, TcpStream>>),
}

impl RemoteStream {
    /// The underlying TCP socket — for read-timeout tuning on either variant.
    pub(crate) fn tcp(&self) -> &TcpStream {
        match self {
            RemoteStream::Plain(s) => s,
            RemoteStream::Tls(t) => t.get_ref(),
        }
    }
}

impl Read for RemoteStream {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        match self {
            RemoteStream::Plain(s) => s.read(buf),
            RemoteStream::Tls(t) => t.read(buf),
        }
    }
}

impl Write for RemoteStream {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        match self {
            RemoteStream::Plain(s) => s.write(buf),
            RemoteStream::Tls(t) => t.write(buf),
        }
    }
    fn flush(&mut self) -> io::Result<()> {
        match self {
            RemoteStream::Plain(s) => s.flush(),
            RemoteStream::Tls(t) => t.flush(),
        }
    }
}

pub(crate) type ClientWs = WebSocket<RemoteStream>;

const DEFAULT_PORT: u16 = 8765;
// Output history kept per terminal. A phone that was away (locked, backgrounded,
// briefly offline) resumes from its own byte offset, so the ring is sized for how
// much output a chatty agent produces while the screen is off — well beyond what
// a fresh screen is seeded with, since replaying the whole thing into a newly
// opened terminal would be needless work.
const RING_CAP: usize = 512 * 1024; // output kept for resuming an away phone
const SEED_CAP: usize = 96 * 1024; // recent scrollback replayed onto a fresh screen
pub(crate) const POLL: Duration = Duration::from_millis(25); // read-timeout / outbound-drain cadence
const AUTH_TIMEOUT: Duration = Duration::from_secs(20);
// Liveness for the post-auth loop, keyed off any successful read — a data frame,
// or the protocol-level Ping the phone sends every 20s, or the Pong answering
// ours (URLSession replies to those on its own). A healthy connection never comes
// near either threshold; a phone that vanished without a RST does.
pub(crate) const READ_SILENCE_PING: Duration = Duration::from_secs(30); // send a protocol Ping past this
pub(crate) const READ_SILENCE_DEAD: Duration = Duration::from_secs(90); // give the connection up past this
                                                                        // Fail a blocked write instead of hanging for the kernel's retransmission
                                                                        // timeout (minutes) on a peer that stopped ACKing.
pub(crate) const WRITE_TIMEOUT: Duration = Duration::from_secs(20);
// How long a goodbye gets to reach the phones: several drain ticks of every
// connection thread, short enough not to hold up sleep or quit.
const FAREWELL_FLUSH: Duration = Duration::from_millis(250);
/// The longest quitting or sleeping waits on withdrawals still gathering.
const WITHDRAW_WAIT: Duration = Duration::from_secs(2);
const PAIRING_CODE_TTL: Duration = Duration::from_secs(10 * 60); // armed pairing-code lifetime
const WRONG_CODE_DELAY: Duration = Duration::from_millis(500); // per-attempt brute-force brake
const OUT_QUEUE: usize = 1024; // per-client outbound depth; overflow drops (phone resyncs)
const PAIR_APPROVE_WINDOW: Duration = Duration::from_secs(30); // approve-on-Mac decision deadline
const PAIR_MIN_GAP_MS: i64 = 5000; // min spacing between approve-on-Mac dialogs (anti-nag)
const DEVICE_REFRESH_GAP: Duration = Duration::from_secs(1); // shared device-list re-read gap
const DEVICE_REFRESH_FLOOR: Duration = Duration::from_millis(100); // min spacing between failed re-reads
const LIVE_REFRESH_GAP: Duration = Duration::from_secs(5); // established-session device-list re-read gap

/// Sent in `paired` and `ready`: requests this Mac answers that an older one
/// silently ignores, so the phone only sends what will get a reply.
const PHONE_FEATURES: &[&str] = &[
    crate::project_about::PHONE_FEATURE,
    crate::link_icons::PHONE_FEATURE,
    crate::peeruploadhost::FILE_UPLOAD_FEATURE,
    crate::remote_service_logs::WATCH_FEATURE,
    SERVICE_RESTART_FEATURE,
    crate::remote_answers::FEATURE,
    crate::remote_answers::SESSION_FEATURE,
    conversation::FEATURE,
    conversation::IMAGES_FEATURE,
    conversation::AGENTS_FEATURE,
    crate::agent_conversation_pins::FEATURE,
    crate::answervideo::FEATURE,
    RESTART_TERMINAL_FEATURE,
    tab_menu::RESTART_AGENT_FEATURE,
    tab_menu::FEATURE,
    tab_menu::MOVE_FEATURE,
    tab_menu::CONTINUE_IN_FEATURE,
    tab_menu::CLOSE_WHEN_DONE_FEATURE,
    tab_account::FEATURE,
    crate::remote_agents::LAUNCH_FEATURE,
    crate::remote_agents::SESSIONS_FEATURE,
    crate::remote_agents::ACTION_PROMPT_FEATURE,
    crate::remote_agents::ACCOUNT_FEATURE,
    crate::remote_agents::TYPED_FEATURE,
    crate::remote_chat_search::FEATURE,
    crate::remote_files::FEATURE,
    crate::remote_files::LOCATE_FEATURE,
    answer::FEATURE,
    dialog::FEATURE,
    dialog::FORM_FEATURE,
    dialog::INPUT_FEATURE,
    dialog::AMEND_FEATURE,
    dialog::MCP_FORM_FEATURE,
    dialog::START_FEATURE,
    rewind::FEATURE,
    stop_agent::FEATURE,
    take_back::FEATURE,
    crate::agent_launch_modes::FEATURE,
    undo_turn::FEATURE,
    undo_turn::FILE_FEATURE,
    agent_status::FEATURE,
    GIT_DISCARD_FILES_FEATURE,
    conflicts::FEATURE,
    live::FEATURE,
    live::START_FEATURE,
    live::REFRESH_FEATURE,
    icon_count::FEATURE,
    crate::weekly_recap::PHONE_FEATURE,
    crate::weekly_recap::PHONE_MONTH_FEATURE,
    crate::remote_seen::FEATURE,
    paused::FEATURE,
    job_pause::FEATURE,
    job_skip::FEATURE,
    mail_preview::FEATURE,
    crate::jobs::skill::FEATURE,
    crate::remote_pins::FEATURE,
    crate::remote_history::FEATURE,
    crate::remote_history::SEARCH_FEATURE,
    branches::PULLS_FEATURE,
    branches::ISSUE_FEATURE,
    reminders::FEATURE,
    crate::remote_claude::READ_USAGE_FEATURE,
    crate::remote_claude::ALLOW_FEATURE,
    crate::remote_codex::FEATURE,
    generate::FEATURE,
    signin::FEATURE,
    signin::STOP_FEATURE,
    tab_share::FEATURE,
    crate::wakeonlan::FEATURE,
    crate::keepawake_cmds::PHONE_FEATURE,
    power::FEATURE,
    disk_free::FEATURE,
    crate::remote_lpm_commands::FEATURE,
    crate::remote_lpm_commands::OTHER_SKILLS_FEATURE,
    crate::remote_lpm_commands::NESTED_FOLDERS_FEATURE,
    crate::remote_lpm_commands::COMMAND_USED_FEATURE,
    crate::remote_lpm_commands::SKILL_UPDATES_FEATURE,
    crate::remote_lpm_commands::SKILL_CHANGES_FEATURE,
    crate::remote_lpm_commands::AGENT_USE_FEATURE,
    crate::remote_mcp_servers::FEATURE,
    crate::remote_ci::FEATURE,
    crate::remote_ci::COMMITS_FEATURE,
    crate::remote_ci::MERGE_FEATURE,
    crate::remote_ci::FIX_LOOP_FEATURE,
    crate::remote_ci::MERGE_WATCH_FEATURE,
    crate::remote_run_after::FEATURE,
    crate::remote_popup::FEATURE,
    crate::remote_popup::APP_FEATURE,
    review::SECRETS_FEATURE,
    commit_parts::FEATURE,
    review::BRANCH_FEATURE,
    last_turn::FEATURE,
    env_secrets::FEATURE,
    review::DISCUSSION_FEATURE,
    issues::FEATURE,
    merged_copies::FEATURE,
    check_log::FEATURE,
    pr_threads::FEATURE,
    pr_review::FEATURE,
    git_pictures::FEATURE,
    issue_start::FEATURE,
    file_write::FEATURE,
    new_folder::FEATURE,
    ssh_check::FEATURE,
    chat_model::FEATURE,
    talk::FEATURE,
    talk::CHANGE_FEATURE,
    tell_when::FEATURE,
    todos::FEATURE,
    todos::NEXT_ON_FEATURE,
    todos::RUN_IN_TAB_FEATURE,
    todos::RUN_OPEN_TAB_FEATURE,
    todo_result::FEATURE,
    // `profiles` on `saveService`: the profiles the service starts with.
    "serviceProfiles",
    crate::aigen_limit::PHONE_FEATURE,
    crate::copyports_app::PHONE_FEATURE,
    crate::copy_scripts::PHONE_FEATURE,
    copy_work::SETUP_FEATURE,
    copy_work::MERGE_FEATURE,
    duplicate::PROMPTS_FEATURE,
    crate::startcheck::PHONE_FEATURE,
    crate::startcheck::SERVICE_FEATURE,
    crate::remote_notes::PIN_FEATURE,
    crate::remote_notes::SEARCH_OTHERS_FEATURE,
    crate::remote_notes::MENTIONS_FEATURE,
    crate::remote_memory::SEARCH_FEATURE,
    crate::message_history_undo::PHONE_FEATURE,
    crate::message_history_folders::PHONE_FEATURE,
    crate::worktree_start::FEATURE,
];

/// `PHONE_FEATURES`, and what depends on this machine as well as this build.
pub(crate) fn phone_features() -> Vec<&'static str> {
    let mut features = PHONE_FEATURES.to_vec();
    if dictation::available() {
        features.push(dictation::FEATURE);
    }
    if queued::available() {
        features.push(queued::FEATURE);
    }
    if limit_ways::available() {
        features.push(limit_ways::FEATURE);
    }
    if open_tab::available() {
        features.push(open_tab::FEATURE);
    }
    features
}

/// The phone may send `gitDiscardFiles`.
const GIT_DISCARD_FILES_FEATURE: &str = "gitDiscardFiles";

/// The phone may send `restartService` / `stopService`.
const SERVICE_RESTART_FEATURE: &str = "serviceRestart";

/// The phone may send `restartTerminal`.
const RESTART_TERMINAL_FEATURE: &str = "restartTerminal";

/// Whether a device-list re-read may wait for a save that is in progress.
#[derive(Clone, Copy)]
enum RefreshWait {
    /// Wait: this read decides whether a phone is authorized, so it has to see
    /// the current truth rather than skip and accept a stale list.
    Block,
    /// Come straight back if the store is busy. This one runs at the top of the
    /// connection loop, ahead of the outbound drain, so waiting out another
    /// instance's save would stall a phone's terminal output — and the next pass
    /// is 25ms away.
    Skip,
}

#[derive(Clone, Copy)]
struct PushPreferences {
    waiting: bool,
    done: bool,
    error: bool,
    automation_started: bool,
    automation_done: bool,
    automation_error: bool,
    weekly_recap: bool,
    ci: bool,
    disk: bool,
    generate: bool,
    signin: bool,
    share: bool,
    count: bool,
}

impl PushPreferences {
    /// A registration's `notify` object: a missing object or any missing field
    /// keeps agent alerts on and automation, weekly recap, CI and disk alerts off.
    fn from_notify(notify: Option<&Value>) -> Self {
        let pref = |name: &str, fallback: bool| {
            notify
                .and_then(|n| n.get(name))
                .and_then(Value::as_bool)
                .unwrap_or(fallback)
        };
        Self {
            waiting: pref("waiting", true),
            done: pref("done", true),
            error: pref("error", true),
            automation_started: pref("automationStarted", false),
            automation_done: pref("automationDone", false),
            automation_error: pref("automationError", false),
            weekly_recap: pref("weeklyRecap", false),
            ci: pref("ci", false),
            disk: pref("disk", false),
            generate: pref("generate", false),
            signin: pref("signin", false),
            share: pref("share", false),
            count: pref("count", false),
        }
    }
}

/// This host's user-visible name, resolved once per process. Prefers the macOS
/// Sharing pane's ComputerName, falling back to the hostname (see sys.rs).
pub(crate) fn server_name() -> String {
    static NAME: std::sync::OnceLock<String> = std::sync::OnceLock::new();
    NAME.get_or_init(|| {
        let mut base = crate::sys::machine_name();
        // Suffix the dev build so the phone's switcher shows two distinct entries
        // when a dev and a prod instance run on the same Mac.
        if shows_dev_marker() {
            base.push_str(" (dev)");
        }
        base
    })
    .clone()
}

/// A recording instance stands in for a user's Mac, so it carries no dev
/// marker even though it is a debug build.
fn shows_dev_marker() -> bool {
    is_dev_instance() && crate::lesson::machine_name().is_none()
}

/// The listen port for a configured value and flavor. The dev instance sits at the
/// prod effective port + 2 (8766 is the Mac-to-Mac peer host) so the two instances
/// can never collide through the shared remote.json, including a user-set port.
fn effective_port_for(p: u16, dev: bool) -> u16 {
    let base = if p == 0 { DEFAULT_PORT } else { p };
    if dev {
        base + 2
    } else {
        base
    }
}

pub(crate) fn effective_port(p: u16) -> u16 {
    effective_port_for(p, is_dev_instance())
}

// --- shared state ------------------------------------------------------------

struct Client {
    tx: SyncSender<String>,
    subs: Arc<Mutex<HashSet<String>>>,
    device_id: String,
    route: Route,
    /// A phone another Mac relays here over its peer link (remote/relayed.rs),
    /// not one on this machine's own phone server.
    relayed: bool,
    away: Arc<away::Away>,
}

/// Recent output for one terminal, positioned in that terminal's byte stream.
/// `base` is the stream offset of the first byte still held, so a phone that
/// reports how far it got can be handed exactly the slice it missed.
#[derive(Default)]
struct Ring {
    buf: VecDeque<u8>,
    base: u64,
    modes: crate::ptymodes::Modes,
    /// The modes as the bytes no longer held left them.
    modes_before: crate::ptymodes::Modes,
    screen: screen::Screen,
}

impl Ring {
    /// Total bytes this terminal has ever emitted — the offset a client is at
    /// once it has applied everything in the ring.
    fn total(&self) -> u64 {
        self.base + self.buf.len() as u64
    }
}

#[derive(Default)]
struct HubInner {
    spent_code: Mutex<Option<spent_code::SpentCode>>,
    clients: Mutex<HashMap<u64, Client>>,
    // Devices whose app said it left the screen (`presence`) while its socket
    // stays up — a locked phone keeps one for minutes. Alerts still go to these.
    away: Mutex<HashSet<String>>,
    rings: Mutex<HashMap<String, Ring>>,
    // Live terminal id -> display label, pushed from the frontend (which owns the
    // tab tree). terminals.json persists labels but strips the ephemeral pty id,
    // so the frontend is the only source of the id->label mapping. Upsert-only:
    // dead ids linger harmlessly since only live sessions are ever reported.
    labels: Mutex<HashMap<String, String>>,
    // Live terminal id -> AI CLI ("claude"/"codex"/…) the frontend says the
    // terminal runs; absent for plain shells, one whose agent exited included.
    // Drives the mobile composer's slash-command autocomplete and which tabs
    // hold prompts for later.
    clis: Mutex<HashMap<String, String>>,
    // Live terminal id -> the agent conversation it runs, when its transcript is
    // on this Mac. Replaced on every push (a /clear or fork mints a new id), and
    // what the phone's copy key reads: the phone names the terminal, never the
    // session.
    agent_sessions: Mutex<HashMap<String, crate::remote_answers::AgentSession>>,
    // Live terminal id -> pinned, pushed from the frontend tab tree so the phone
    // can show the pin state and offer Pin/Unpin in the tab menu.
    pinned: Mutex<HashMap<String, bool>>,
    // Live terminal id -> which of fork / fork into copy / conversation title the
    // desktop's tab menu offers for it, so the phone's offers the same.
    tab_caps: Mutex<HashMap<String, tab_menu::TabCaps>>,
    // Live terminal id -> whether the desktop's tab menu offers Claude account
    // for it, and the account it's moving to while it moves.
    tab_accounts: Mutex<HashMap<String, tab_account::TabAccount>>,
    // Live terminal id -> where its chat and its forks part (the desktop's
    // forkMarks.ts), for the phone's chat to mark the same; absent with none.
    tab_forks: Mutex<HashMap<String, Value>>,
    // Live terminal id -> the desktop tab's own identity (its historyKey), the same
    // across the new terminals a restart or a move to another account gives it, so
    // a phone keeps the tab's row in place.
    tab_keys: Mutex<HashMap<String, String>>,
    // Live terminal id -> the project action that opened its tab; absent with none.
    tab_actions: Mutex<HashMap<String, String>>,
    // Live terminal id -> tab emoji (from the frontend tab tree), so the phone can
    // show the same per-terminal tab icon the desktop does. Empty when unset.
    emojis: Mutex<HashMap<String, String>>,
    drafts: Mutex<drafts::Drafts>,
    // project -> the ORDERED terminal ids in that project's tab tree (desktop tab
    // order), replaced on each frontend push. The phone's terminal list is emitted
    // in this order and scoped to it (intersected with live PTYs), so it matches
    // the desktop's tab order and orphaned/leaked PTYs — live sessions no longer in
    // any tab tree — never appear. Unlike labels (upsert-only), this is
    // authoritative membership + order.
    tree_ids: Mutex<HashMap<String, Vec<String>>>,
    // project -> the tabs as remotes last saw them (ids, names, pins, icons), so
    // a change goes out once and only when there is one.
    tree_sigs: Mutex<HashMap<String, String>>,
    // Projects a remote asked about before the desktop showed them this run; each
    // is offered to the main window once to restore in the background.
    woken: Mutex<HashSet<String>>,
    // lpm said goodbye on quitting: the terminals it is killing aren't programs
    // that exited, nor tabs that closed, as far as a phone is concerned.
    quitting: AtomicBool,
    // Relayed phone -> its name, for the "Active on <name>" placeholder: a phone
    // relayed here isn't one of this machine's paired devices.
    relay_names: Mutex<HashMap<String, String>>,
    // Queued phone requests to run an action / open a terminal. The frontend
    // drains this via remote_take_run_actions — the emitted event is only a
    // wake-up, so a request survives arriving before the main window's
    // listener is mounted (app just launched, window re-created).
    pending_run_actions: Mutex<Vec<Value>>,
    // (project, status key) -> last (value, ts) pushed as a notification, so a
    // re-reported identical status never re-notifies. Connection-independent (a push
    // is a transition fact, not per-device); recomputed on every status-changed.
    push_dedup: Mutex<HashMap<(String, String), (String, i64)>>,
    withdrawals: withdraw::Withdrawals,
    icon_count: icon_count::IconCount,
    prompts_taken: queued::Taken,
    merged_copies: merged_copies::Lookups,
    config: Mutex<RemoteConfig>,
    // When the shared device list was last re-read from disk, throttling the
    // refresh a connection does before it evaluates an `auth` frame and the slower
    // one an established session does.
    last_device_refresh: Mutex<Option<Instant>>,
    // When a re-read last failed. A failure deliberately doesn't spend the gap
    // above (one unreadable moment would turn away legitimate phones for a whole
    // second), so this floors the retries instead — the pre-auth refresh runs
    // before any authentication, so a permanently damaged file must not let every
    // inbound frame re-read it.
    last_failed_refresh: Mutex<Option<Instant>>,
    // Why the saved mobile settings can't be used, when the file is damaged or
    // unreadable. Nothing can be saved (pairing included) until the user replaces
    // it, and lpm won't overwrite it for them — so the Phone screen has to say
    // so. None while the store is healthy.
    config_error: Mutex<Option<String>>,
    // Why the listener isn't up, when a bind genuinely failed — surfaced in the
    // Phone screen instead of a permanent "Starting…". None once bound (or while
    // the server is off).
    bind_error: Mutex<Option<String>>,
    // The one in-flight approve-on-Mac pairing request (a phone that discovered
    // this Mac and asked to pair without a code). One at a time; the connection
    // thread parks on its decision channel while the user sees the dialog.
    pending_pair: Mutex<Option<PendingPair>>,
    // Millis of the last approve-on-Mac dialog presented, to space prompts out
    // (anti-nag / rate limit) even across separate connections.
    last_pair_prompt: Mutex<i64>,
    next_id: AtomicU64,
    generation: AtomicU64, // bumped on every (re)start to retire old accept/conn threads
    enabled: AtomicBool,   // mirror of config.enabled, checked on the pty flush hot path
    running: AtomicBool,   // a listener is currently bound
    // The port the listener was last started on, None while the server is off.
    applied: Mutex<Option<u16>>,
}

/// An outstanding approve-on-Mac pairing request. The connection thread owns the
/// receiving half of `decision`; `remote_respond_pair_request` sends the user's
/// Allow/Deny through it (matched by `request_id`).
struct PendingPair {
    request_id: String,
    decision: SyncSender<bool>,
}

#[derive(Clone, Default)]
pub struct RemoteHub {
    inner: Arc<HubInner>,
}

/// What the Phone screen shows when the saved mobile settings can't be read.
/// lpm deliberately leaves the file alone — the pairings in it may still be
/// recoverable — so recovering is the user's call, and the copy names the file.
fn config_unusable_message() -> String {
    format!(
        "lpm can't read its saved mobile settings, so pairing is paused. The file {} may be damaged — remove it and pair your device again.",
        crate::remotestore::config_path().display()
    )
}

impl RemoteHub {
    /// The agent conversation the desktop said terminal `id` runs.
    pub(crate) fn agent_session(&self, id: &str) -> Option<crate::remote_answers::AgentSession> {
        self.inner.agent_sessions.lock().unwrap().get(id).cloned()
    }

    fn config(&self) -> RemoteConfig {
        self.inner.config.lock().unwrap().clone()
    }

    /// Apply `f` to the persisted config: see `remotestore::update`. `None` means
    /// the change is not in effect (it could not be saved). The closure must not
    /// call back into any other config path — it runs with the store held and
    /// would deadlock.
    fn update_config<T>(&self, f: impl FnOnce(&mut RemoteConfig) -> T) -> Option<T> {
        self.update_config_opt(|cfg| Some(f(cfg)))
    }

    /// `update_config` where the closure may decline: returning `None` leaves the
    /// stored config completely untouched.
    fn update_config_opt<T>(&self, f: impl FnOnce(&mut RemoteConfig) -> Option<T>) -> Option<T> {
        self.update_config_result(f).unwrap_or(None)
    }

    /// `update_config_opt` for a caller that has to tell a change the closure
    /// declined (`Ok(None)`) apart from one that could not be saved (`Err`) —
    /// the phone is told two different things.
    fn update_config_result<T>(
        &self,
        f: impl FnOnce(&mut RemoteConfig) -> Option<T>,
    ) -> Result<Option<T>, String> {
        let out = self.note_store(update(&self.inner.config, f));
        if let Err(e) = &out {
            eprintln!("warning: could not save remote.json: {e}");
        }
        out
    }

    /// `update_config` for the callers that surface a save failure to the UI.
    pub(crate) fn try_update_config<T>(
        &self,
        f: impl FnOnce(&mut RemoteConfig) -> T,
    ) -> Result<T, String> {
        self.note_store(update(&self.inner.config, |cfg| Some(f(cfg))))?
            .ok_or_else(|| "the mobile settings were not saved".to_string())
    }

    /// Record what a store operation says about the saved settings file, then hand
    /// its result on. A file we can't read blocks every save, pairing included,
    /// and only the Phone screen can tell the user — so it is remembered, not
    /// just logged. Any operation that got as far as the file clears it.
    fn note_store<T>(&self, out: Result<T, StoreError>) -> Result<T, String> {
        self.set_config_error(match &out {
            Err(e) if e.is_unusable() => Some(config_unusable_message()),
            _ => None,
        });
        out.map_err(|e| e.to_string())
    }

    fn config_error(&self) -> Option<String> {
        self.inner.config_error.lock().unwrap().clone()
    }

    /// Re-classify the saved settings file, so what the pane reports is what is
    /// true now rather than whatever the last save happened to find: the user may
    /// have replaced a damaged file since, and a failure a phone ran into alone
    /// never passed through the pane at all.
    fn recheck_config(&self) {
        let _ = self.note_store(config_status());
    }

    fn set_config_error(&self, err: Option<String>) {
        *self.inner.config_error.lock().unwrap() = err;
    }

    /// Adopt the on-disk device list so this instance honours pairings and
    /// revocations made by a second instance sharing ~/.lpm. Throttled, and never
    /// on the per-connection hot path: a connection calls this once, before it
    /// evaluates its `auth` frame.
    fn refresh_devices(&self) {
        self.refresh_devices_as_of(Instant::now());
    }

    /// The same adoption for a connection that is already established, on a much
    /// slower gap: a device revoked in the other instance keeps a live socket
    /// until something re-reads the list, and an idle phone never re-authenticates.
    /// Process-global, so this costs one small file read every few seconds for the
    /// whole app no matter how many phones are connected.
    fn refresh_live_devices(&self) {
        self.refresh_devices_within(LIVE_REFRESH_GAP, Instant::now(), RefreshWait::Skip);
    }

    /// `refresh_devices` against a caller-supplied clock.
    fn refresh_devices_as_of(&self, now: Instant) -> bool {
        self.refresh_devices_within(DEVICE_REFRESH_GAP, now, RefreshWait::Block)
    }

    /// Re-read the shared device list when the last successful read is at least
    /// `gap` old, returning whether it happened. The gap is only spent on a read
    /// that actually happened: a transient read failure that burned it would turn
    /// away, for a whole second, phones this instance would otherwise have
    /// accepted. A failure spends `DEVICE_REFRESH_FLOOR` instead, which is what
    /// keeps a damaged file from being re-read on every inbound frame. A store the
    /// `Skip` caller found busy spends nothing at all — it never reached the file,
    /// so its next pass simply tries again.
    fn refresh_devices_within(&self, gap: Duration, now: Instant, wait: RefreshWait) -> bool {
        let last = *self.inner.last_device_refresh.lock().unwrap();
        if last.is_some_and(|t| now.saturating_duration_since(t) < gap) {
            return false;
        }
        let failed = *self.inner.last_failed_refresh.lock().unwrap();
        if failed.is_some_and(|t| now.saturating_duration_since(t) < DEVICE_REFRESH_FLOOR) {
            return false;
        }
        let read = match wait {
            RefreshWait::Block => refresh_devices(&self.inner.config),
            RefreshWait::Skip => match try_refresh_devices(&self.inner.config) {
                Some(out) => out,
                None => return false,
            },
        };
        let adopted = self.note_store(read);
        if adopted.is_err() {
            *self.inner.last_failed_refresh.lock().unwrap() = Some(now);
            return false;
        }
        *self.inner.last_device_refresh.lock().unwrap() = Some(now);
        true
    }

    /// This Mac's stable id, minting and persisting one if it is somehow still
    /// unset (start() normally does this at load time).
    pub(crate) fn server_id(&self) -> String {
        let known = self.inner.config.lock().unwrap().flavor_server_id();
        if !known.is_empty() {
            return known;
        }
        if let Some(id) = self.update_config(|cfg| {
            cfg.ensure_server_id();
            cfg.flavor_server_id()
        }) {
            return id;
        }
        // The config can't be saved right now (unreadable or read-only). Mint an
        // id for this session anyway: an empty one would leave the phone unable to
        // tell this Mac apart from any other.
        let mut cfg = self.inner.config.lock().unwrap();
        cfg.ensure_server_id();
        cfg.flavor_server_id()
    }

    fn bind_error(&self) -> Option<String> {
        self.inner.bind_error.lock().unwrap().clone()
    }

    fn set_bind_error(&self, err: Option<String>) {
        *self.inner.bind_error.lock().unwrap() = err;
    }

    /// Register a new approve-on-Mac pairing request, returning its id, the
    /// human-verified match code, and the receiver the connection thread parks
    /// on. `None` when one is already pending or the anti-nag gap hasn't elapsed
    /// (caller replies `pairDenied`/`busy`).
    fn begin_pair_request(&self) -> Option<(String, String, mpsc::Receiver<bool>)> {
        let mut pending = self.inner.pending_pair.lock().unwrap();
        if pending.is_some() {
            return None; // one dialog at a time
        }
        let now = crate::status::now_millis();
        {
            let mut last = self.inner.last_pair_prompt.lock().unwrap();
            if now - *last < PAIR_MIN_GAP_MS {
                return None; // presented one too recently
            }
            *last = now;
        }
        let request_id = uuid::Uuid::new_v4().to_string();
        let match_code = gen_match_code();
        let (tx, rx) = mpsc::sync_channel::<bool>(1);
        *pending = Some(PendingPair {
            request_id: request_id.clone(),
            decision: tx,
        });
        Some((request_id, match_code, rx))
    }

    /// Deliver the user's Allow/Deny to the waiting connection thread and clear
    /// the pending slot. No-op if the request already resolved (timeout/hang-up).
    fn respond_pair_request(&self, request_id: &str, allow: bool) {
        let mut pending = self.inner.pending_pair.lock().unwrap();
        if pending.as_ref().is_some_and(|p| p.request_id == request_id) {
            if let Some(p) = pending.take() {
                let _ = p.decision.try_send(allow);
            }
        }
    }

    /// Drop the pending request if it is still this one (idempotent teardown for
    /// the timeout / phone-disconnect endings).
    fn clear_pair_request(&self, request_id: &str) {
        let mut pending = self.inner.pending_pair.lock().unwrap();
        if pending.as_ref().is_some_and(|p| p.request_id == request_id) {
            *pending = None;
        }
    }

    fn device_exists(&self, id: &str) -> bool {
        self.inner
            .config
            .lock()
            .unwrap()
            .devices
            .iter()
            .any(|d| d.id == id)
    }

    fn device_phone_id(&self, id: &str) -> String {
        let cfg = self.inner.config.lock().unwrap();
        cfg.devices
            .iter()
            .find(|d| d.id == id)
            .map(|d| d.phone_id.clone())
            .unwrap_or_default()
    }

    /// Stamp a paired phone's install id on its record the first time it sends
    /// one (a phone paired before it did), so a later removal can name it.
    fn note_phone_id(&self, id: &str, phone_id: &str) {
        if phone_id.is_empty() || self.device_phone_id(id) == phone_id {
            return;
        }
        self.update_config_opt(|cfg| {
            let device = cfg.devices.iter_mut().find(|d| d.id == id)?;
            device.phone_id = phone_id.to_string();
            Some(())
        });
    }

    /// Whether the phone was removed here, as of the file on disk.
    pub(crate) fn phone_revoked(&self, phone_id: &str) -> bool {
        self.refresh_devices();
        self.inner.config.lock().unwrap().phone_revoked(phone_id)
    }

    /// Recent scrollback to replay onto a fresh screen, with the stream offset it
    /// ends at. A partial leading line is dropped when the text starts mid-stream,
    /// so the replay begins on a clean row, and the modes the program turned on
    /// before it are put back ahead of it.
    fn ring_seed(&self, id: &str) -> (String, u64) {
        let rings = self.inner.rings.lock().unwrap();
        let Some(r) = rings.get(id) else {
            return (String::new(), 0);
        };
        let skip = r.buf.len().saturating_sub(SEED_CAP);
        let partial = skip > 0 || r.base > 0;
        let text = crate::ptyring::replay(&r.buf, skip..r.buf.len(), partial, &r.modes_before);
        (text, r.total())
    }

    /// Append a chunk of a terminal's output, drawn on a screen of `size`,
    /// returning the stream offset it ends at. The oldest bytes fall off once the
    /// ring is full; `base` tracks them so offsets stay absolute for the
    /// terminal's whole life.
    fn ring_push(&self, id: &str, text: &str, size: (u16, u16)) -> u64 {
        let mut rings = self.inner.rings.lock().unwrap();
        let ring = rings.entry(id.to_string()).or_default();
        ring.modes.feed(text.as_bytes());
        ring.screen.feed(text, size);
        ring.buf.extend(text.as_bytes());
        let over = ring.buf.len().saturating_sub(RING_CAP);
        if over > 0 {
            ring.modes_before.feed(ring.buf.drain(..over));
            ring.base += over as u64;
        }
        ring.total()
    }

    /// The output a client missed since stream offset `from`, with the offset it
    /// ends at — what lets a phone that was away pick its screen back up instead
    /// of rebuilding it from a replay. `None` when `from` has already scrolled out
    /// of the ring, or lies ahead of it (a terminal that restarted), so only a
    /// full replay can resync.
    fn ring_since(&self, id: &str, from: u64) -> Option<(String, u64)> {
        let rings = self.inner.rings.lock().unwrap();
        let r = rings.get(id)?;
        if from < r.base || from > r.total() {
            return None;
        }
        let bytes: Vec<u8> = r
            .buf
            .iter()
            .skip((from - r.base) as usize)
            .copied()
            .collect();
        Some((String::from_utf8_lossy(&bytes).into_owned(), r.total()))
    }

    /// `read` of what `id`'s screen shows now, if its output is kept.
    fn on_screen<T>(&self, id: &str, read: impl FnOnce(&crate::termgrid::Grid) -> T) -> Option<T> {
        let rings = self.inner.rings.lock().unwrap();
        rings.get(id).map(|r| read(r.screen.grid()))
    }

    /// How much `id` has printed, if its output is kept.
    fn printed(&self, id: &str) -> Option<u64> {
        self.inner.rings.lock().unwrap().get(id).map(Ring::total)
    }

    fn drop_ring(&self, id: &str) {
        self.inner.rings.lock().unwrap().remove(id);
        mcp_text::forget(id);
        message_enter::forget(id);
        agent_mode::forget(id);
        one_answer::forget(id);
        alerted::forget(id);
        uncover::forget(id);
    }

    fn bracketed_paste(&self, id: &str) -> bool {
        self.inner
            .rings
            .lock()
            .unwrap()
            .get(id)
            .is_some_and(|r| r.modes.bracketed_paste())
    }

    fn focus_reports(&self, id: &str) -> bool {
        self.inner
            .rings
            .lock()
            .unwrap()
            .get(id)
            .is_some_and(|r| r.modes.focus_reports())
    }

    /// Whether a phone's app is showing; one that isn't still gets alerts.
    fn set_on_screen(&self, device_id: &str, on_screen: bool) {
        let mut away = self.inner.away.lock().unwrap();
        if on_screen {
            away.remove(device_id);
        } else {
            away.insert(device_id.to_string());
        }
    }

    /// A paired device's friendly name (for the "Active on <name>" placeholder),
    /// falling back to a generic label.
    fn device_name(&self, id: &str) -> String {
        self.inner
            .config
            .lock()
            .unwrap()
            .devices
            .iter()
            .find(|d| d.id == id)
            .map(|d| crate::remotepresence::display_name(d).to_string())
            .or_else(|| self.inner.relay_names.lock().unwrap().get(id).cloned())
            .filter(|n| !n.is_empty())
            .unwrap_or_else(|| "iPhone".to_string())
    }
}

// --- output tee (called from pty::flush / exit) ------------------------------

/// Append a PTY output chunk, drawn on a terminal of `size`, to its ring and fan
/// it out to subscribed phones. A no-op when the server is disabled. Never blocks
/// the reader: the ring append is a bounded copy and client sends are
/// non-blocking (drop on a full queue).
pub fn tee_output(app: &AppHandle, id: &str, _project: &str, text: &str, size: (u16, u16)) {
    let Some(hub) = app.try_state::<RemoteHub>() else {
        return;
    };
    if !keeps_output(app, &hub) {
        return;
    }
    hub.tee(id, text, size);
}

/// Tell subscribed phones a terminal exited and free its ring.
pub fn tee_exit(app: &AppHandle, id: &str, code: i32) {
    let Some(hub) = app.try_state::<RemoteHub>() else {
        return;
    };
    if !keeps_output(app, &hub) || hub.inner.quitting.load(Ordering::SeqCst) {
        return;
    }
    hub.tee_exit(id, code);
}

impl RemoteHub {
    fn tee(&self, id: &str, text: &str, size: (u16, u16)) {
        let off = self.ring_push(id, text, size);
        let start = off.saturating_sub(text.len() as u64);
        // `off` positions the chunk in the terminal's byte stream: a phone uses it to
        // drop what a seed already covered and to notice a gap (this queue drops on
        // overflow) so it can ask for the missing slice.
        let mut payload = None;
        let clients = self.inner.clients.lock().unwrap();
        for c in clients.values() {
            if !c.subs.lock().unwrap().contains(id) {
                continue;
            }
            match c.away.chunk(id, start, off) {
                away::Chunk::Send => {
                    let frame = payload.get_or_insert_with(|| {
                        json!({ "t": "o", "id": id, "d": text, "off": off }).to_string()
                    });
                    let _ = c.tx.try_send(frame.clone());
                }
                away::Chunk::Held => {}
                away::Chunk::CatchUp(from) => {
                    if let Some(frame) = away::missed(self, id, from) {
                        let _ = c.tx.try_send(frame);
                    }
                }
            }
        }
    }

    /// A phone that shows the terminal as a chat reads the agent's input box off its
    /// own copy of the screen, which only holds what was drawn while it has the
    /// terminal's size.
    fn tell_size(&self, id: &str, cols: u16, rows: u16) {
        let payload = json!({ "t": "size", "id": id, "cols": cols, "rows": rows }).to_string();
        let clients = self.inner.clients.lock().unwrap();
        for c in clients.values() {
            if c.subs.lock().unwrap().contains(id) {
                let _ = c.tx.try_send(payload.clone());
            }
        }
    }

    fn tee_exit(&self, id: &str, code: i32) {
        let payload = json!({ "t": "exit", "id": id, "code": code }).to_string();
        {
            let clients = self.inner.clients.lock().unwrap();
            for c in clients.values() {
                if c.subs.lock().unwrap().contains(id) {
                    // The ring goes with the exit, so what an away phone missed goes first.
                    if let Some(frame) = c
                        .away
                        .take(id)
                        .and_then(|from| away::missed(self, id, from))
                    {
                        let _ = c.tx.try_send(frame);
                    }
                    let _ = c.tx.try_send(payload.clone());
                }
            }
        }
        self.drop_ring(id);
    }
}

/// Whether terminal output is kept for phones: this machine's own phone server
/// is on, or a Mac it hosts as a peer may relay a phone here, whose terminals
/// have to open on their recent output like any other phone's.
/// Whether terminal output is recorded for phones or peer Macs to replay.
pub(crate) fn records_output(app: &AppHandle) -> bool {
    app.try_state::<RemoteHub>()
        .is_some_and(|hub| keeps_output(app, &hub))
}

fn keeps_output(app: &AppHandle, hub: &RemoteHub) -> bool {
    hub.inner.enabled.load(Ordering::Relaxed) || crate::peer::hosting(app)
}

/// Whether any phone is attached right now. Lets a hot emitter skip building a
/// frame — and any I/O that feeds it — when the fan-out would go nowhere.
fn has_clients(hub: &RemoteHub) -> bool {
    !hub.inner.clients.lock().unwrap().is_empty()
}

pub(crate) fn phones_connected(app: &AppHandle) -> bool {
    app.try_state::<RemoteHub>()
        .is_some_and(|hub| has_clients(hub.inner()))
}

/// Tell every connected phone why its connection is about to end — the machine
/// is going to sleep, lpm is quitting, or remote control was turned off — and
/// give the connection threads a moment to write it before the sockets close.
pub(crate) fn farewell(hub: &RemoteHub, reason: &str) {
    if reason == "quit" {
        hub.inner.quitting.store(true, Ordering::SeqCst);
    }
    let wait = if reason == "off" {
        Duration::ZERO
    } else {
        WITHDRAW_WAIT
    };
    withdraw::send_now(hub, wait, reason != "sleep");
    let enabled = hub.inner.enabled.load(Ordering::Relaxed);
    // A relayed phone came in over a peer link, so turning this machine's own
    // phone server off doesn't end it; sleeping or quitting does.
    let told: Vec<SyncSender<String>> = hub
        .inner
        .clients
        .lock()
        .unwrap()
        .values()
        .filter(|c| if c.relayed { reason != "off" } else { enabled })
        .map(|c| c.tx.clone())
        .collect();
    if told.is_empty() {
        return;
    }
    let frame = json!({ "t": "bye", "reason": reason, "at": crate::status::now_millis() });
    for tx in told {
        let _ = tx.try_send(frame.to_string());
    }
    std::thread::sleep(FAREWELL_FLUSH);
}

fn broadcast(hub: &RemoteHub, val: Value) {
    let payload = val.to_string();
    let clients = hub.inner.clients.lock().unwrap();
    for c in clients.values() {
        let _ = c.tx.try_send(payload.clone());
    }
}

/// `broadcast` for state that outlives the connection that asked for it, so a
/// phone that reconnected mid-run still hears the rest (see remote_git_auto).
pub(crate) fn broadcast_frame(app: &AppHandle, val: Value) {
    if let Some(hub) = app.try_state::<RemoteHub>() {
        broadcast(hub.inner(), val);
    }
}

/// Fan out a terminal's new control owner to paired phones. Called from
/// `control::broadcast` alongside the desktop `app.emit`. No-op when no phone
/// is attached.
pub fn push_control(app: &AppHandle, id: &str, owner: &Option<crate::control::Owner>) {
    let Some(hub) = app.try_state::<RemoteHub>() else {
        return;
    };
    if !has_clients(&hub) {
        return;
    }
    let owner = crate::control::owner_json(owner);
    broadcast(
        hub.inner(),
        json!({ "t": "control", "id": id, "owner": owner }),
    );
}

/// Tell the phones showing a terminal the size it now has.
pub fn push_size(app: &AppHandle, id: &str, cols: u16, rows: u16) {
    if let Some(hub) = app.try_state::<RemoteHub>() {
        hub.tell_size(id, cols, rows);
    }
}

/// The control surface for a paired phone.
fn mobile_owner(hub: &RemoteHub, device_id: &str) -> crate::control::Owner {
    crate::control::Owner::new("mobile", device_id, hub.device_name(device_id))
}

// --- lifecycle ---------------------------------------------------------------

/// Load persisted config, install event forwarders, and start the server if
/// enabled. Called once from lib.rs setup (mirrors socketsrv::start).
pub fn start(hub: RemoteHub, app: AppHandle) {
    *hub.inner.config.lock().unwrap() = load_config();
    // A damaged settings file is never overwritten, so nothing can be saved until
    // the user replaces it. Read it once here so the pane explains that up front
    // instead of after a toggle mysteriously snaps back.
    if let Err(e) = hub.note_store(config_status()) {
        eprintln!("warning: {e}");
    }
    hub.server_id(); // mint and persist this flavor's id on first run
    sweep_pairing_code(&hub);
    seed_claude_limits_enabled();
    install_forwarders(&hub, &app);
    let notify = app.clone();
    crate::keepawake::on_change(move || {
        let _ = notify.emit("remote-devices-changed", ());
    });
    apply(&hub, &app);
}

/// Tell an open Phone screen whether the listener is up, and why not when a bind
/// failed — the pane can't infer either from the command's immediate return,
/// since binding happens on the thread below.
fn emit_server_changed(hub: &RemoteHub, app: &AppHandle) {
    let _ = app.emit(
        "remote-server-changed",
        json!({
            "running": hub.inner.running.load(Ordering::Relaxed),
            "error": hub.bind_error(),
        }),
    );
}

/// Why the server couldn't start on `port`, in the words the Phone screen shows.
/// The cause has to come from the failure itself: a busy port and a port the
/// system reserves fail for entirely different reasons and need different fixes.
fn listen_failure_message(port: u16, err: Option<&std::io::Error>) -> String {
    match err.map(std::io::Error::kind) {
        Some(std::io::ErrorKind::AddrInUse) => format!(
            "Port {port} is already in use — another app or a second copy of lpm may be using it."
        ),
        Some(std::io::ErrorKind::PermissionDenied) => {
            format!("Port {port} isn't available to lpm — pick a port above 1024.")
        }
        _ => format!("lpm couldn't start listening on port {port} — try a different port."),
    }
}

/// (Re)start or stop the listener to match the current config, leaving one that
/// already does alone. Bumping the generation retires any previous accept loop and
/// connection threads.
fn apply(hub: &RemoteHub, app: &AppHandle) {
    let cfg = hub.config();
    if !listener::needs_start(hub, &cfg) {
        sync_keep_awake(hub);
        emit_server_changed(hub, app);
        return;
    }
    if !cfg.enabled {
        farewell(hub, "off");
    }
    let generation = hub.inner.generation.fetch_add(1, Ordering::SeqCst) + 1;
    wake_clients(hub, None);
    hub.inner.enabled.store(cfg.enabled, Ordering::Relaxed);
    sync_keep_awake(hub);
    crate::tailnet::set_forward(crate::tailnet::Service::Phone, None);
    if !cfg.enabled {
        hub.inner.running.store(false, Ordering::Relaxed);
        crate::mdns::withdraw();
        hub.set_bind_error(None);
        emit_server_changed(hub, app);
        return;
    }
    let port = effective_port(cfg.port);
    let addr = format!("0.0.0.0:{port}");
    // Whatever went wrong last time was about the old settings, so clear it before
    // this bind: a user who just moved to a free port must not keep reading the
    // old port's failure.
    hub.set_bind_error(None);
    emit_server_changed(hub, app);
    let server_id = hub.server_id();
    // Bind on a background thread so the invoking command never blocks the UI,
    // and retry: the previous generation's accept loop may still hold the port
    // (it only notices the generation bump on its next ≤200ms tick), so a fresh
    // bind can transiently hit EADDRINUSE. Retrying rides over that window
    // instead of leaving nothing listening.
    let (hub, app) = (hub.clone(), app.clone());
    std::thread::spawn(move || {
        let mut bound = None;
        let mut failure = None;
        for _ in 0..25 {
            if hub.inner.generation.load(Ordering::SeqCst) != generation {
                return; // superseded by a newer apply() — let that one bind
            }
            match TcpListener::bind(&addr) {
                Ok(l) => {
                    bound = Some(l);
                    break;
                }
                Err(e) => {
                    failure = Some(e);
                    std::thread::sleep(Duration::from_millis(100));
                }
            }
        }
        let Some(listener) = bound else {
            eprintln!("warning: mobile remote server could not bind {addr}");
            hub.inner.running.store(false, Ordering::Relaxed);
            crate::mdns::withdraw();
            hub.set_bind_error(Some(listen_failure_message(port, failure.as_ref())));
            emit_server_changed(&hub, &app);
            return;
        };
        // A newer apply() may have superseded us between binding and here; that
        // apply() has already run its own withdraw()/advertise(), so if we went on
        // we'd re-advertise a record the accept_loop below abandons on its first
        // generation check — a Bonjour entry pointing at nothing. Drop the listener
        // (freeing the port for the winning apply()) and bail without advertising.
        if hub.inner.generation.load(Ordering::SeqCst) != generation {
            return;
        }
        let _ = listener.set_nonblocking(true);
        hub.inner.running.store(true, Ordering::Relaxed);
        hub.set_bind_error(None);
        emit_server_changed(&hub, &app);
        crate::mdns::advertise(crate::mdns::AdParams {
            server_id,
            server_name: server_name(),
            port,
            dev: shows_dev_marker(),
        });
        if let Some((forwarded, local)) = crate::tailnet::forward_listener() {
            crate::tailnet::set_forward(
                crate::tailnet::Service::Phone,
                Some(crate::tailnet::Forward {
                    tailnet: port,
                    local,
                }),
            );
            let (hub, app) = (hub.clone(), app.clone());
            std::thread::spawn(move || accept_loop(forwarded, hub, app, generation, true));
        }
        accept_loop(listener, hub, app, generation, false);
    });
}

/// Hold or release keep-awake to match the saved settings (peer.rs adds Allow
/// control). Every caller goes through here, serialized, so the last one to run
/// applies the latest config.
fn sync_keep_awake(hub: &RemoteHub) {
    static SYNC: Mutex<()> = Mutex::new(());
    let _turn = SYNC.lock().unwrap();
    let cfg = hub.config();
    crate::keepawake::set_for_phones(cfg.keep_awake, cfg.enabled);
}

/// Signal a clean shutdown (app exit). Retires threads and drops clients.
pub fn stop(hub: &RemoteHub) {
    hub.inner.generation.fetch_add(1, Ordering::SeqCst);
    hub.inner.enabled.store(false, Ordering::Relaxed);
    hub.inner.running.store(false, Ordering::Relaxed);
    wake_clients(hub, None);
    hub.inner.clients.lock().unwrap().clear();
    crate::mdns::withdraw();
}

/// Wake the connection loops of `device`, or of every phone, so a retirement
/// or a revocation reaches them now rather than on their next idle tick.
/// Relayed phones are skipped: their queue goes to a peer link, not a loop.
fn wake_clients(hub: &RemoteHub, device: Option<&str>) {
    for c in hub.inner.clients.lock().unwrap().values() {
        if !c.relayed && device.is_none_or(|d| c.device_id == d) {
            let _ = c.tx.try_send(WAKE);
        }
    }
}

/// `through_tailnet` marks the listener the built-in Tailscale node hands its
/// connections to.
fn accept_loop(
    listener: TcpListener,
    hub: RemoteHub,
    app: AppHandle,
    generation: u64,
    through_tailnet: bool,
) {
    loop {
        if hub.inner.generation.load(Ordering::SeqCst) != generation {
            return; // retired by a config change or shutdown
        }
        match listener.accept() {
            Ok((stream, peer)) => {
                // The listener is non-blocking (so accept() can poll the
                // generation), and on macOS the accepted socket inherits that
                // flag. A non-blocking socket ignores set_read_timeout — reads
                // return WouldBlock instantly — which would make authenticate's
                // first read fail and the whole handler busy-spin. Force it back
                // to blocking so the read timeouts we set actually apply.
                let _ = stream.set_nonblocking(false);
                let route = Route::of(Some(peer.ip()), through_tailnet);
                let (hub, app) = (hub.clone(), app.clone());
                std::thread::spawn(move || handle_conn(stream, hub, app, generation, route));
            }
            Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(200));
            }
            Err(_) => std::thread::sleep(Duration::from_millis(200)),
        }
    }
}

fn accept_ws(stream: TcpStream) -> Option<ClientWs> {
    let peer = stream
        .peer_addr()
        .map(|p| p.to_string())
        .unwrap_or_else(|_| "unknown".into());
    let _ = stream.set_nodelay(true);
    let _ = stream.set_read_timeout(Some(AUTH_TIMEOUT));
    // Peek one byte to choose the transport: 0x16 is a TLS ClientHello (current
    // clients); anything else is a legacy plaintext WebSocket upgrade (`GET …`).
    // The byte stays buffered in the socket for the handshake that follows.
    let mut first = [0u8; 1];
    match stream.peek(&mut first) {
        Ok(0) | Err(_) => None,
        Ok(_) if crate::peertls::sniff_is_tls(first[0]) => {
            // Wrap the raw socket in a rustls server session before the WebSocket
            // handshake; the TLS handshake itself runs lazily inside accept()'s
            // first reads/writes, bounded by the read timeout just set above.
            let conn = rustls::ServerConnection::new(crate::remotetls::server_config()).ok()?;
            let tls = RemoteStream::Tls(Box::new(rustls::StreamOwned::new(conn, stream)));
            match accept_with_config(tls, crate::wslimit::signing_in()) {
                Ok(ws) => Some(ws),
                Err(e) => {
                    // A failed handshake is the one moment the phone can't tell us
                    // what went wrong (its screen just says the secure connection
                    // failed), so record who tried and why here — both for the dev
                    // console and for support, next to the rest of the remote state.
                    log_handshake_failure(&peer, &e.to_string());
                    None
                }
            }
        }
        // Transitional plaintext branch for the pre-TLS mobile app still on the
        // App Store: run the WebSocket handshake directly on the plain socket.
        // This can be dropped once the pinned (wss-only) app is live in the store.
        Ok(_) => accept_with_config(RemoteStream::Plain(stream), crate::wslimit::signing_in()).ok(),
    }
}

fn log_handshake_failure(peer: &str, reason: &str) {
    let line = format!(
        "{} secure handshake with {peer} failed: {reason}\n",
        time::OffsetDateTime::now_utc()
    );
    eprint!("remote: {line}");
    let path = crate::config::lpm_dir().join("remote-handshake.log");
    if let Ok(mut f) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
    {
        use std::io::Write;
        let _ = f.write_all(line.as_bytes());
    }
}

fn handle_conn(stream: TcpStream, hub: RemoteHub, app: AppHandle, generation: u64, route: Route) {
    let Some(mut ws) = accept_ws(stream) else {
        return;
    };
    let outcome = match authenticate(&mut ws, &hub) {
        FirstFrame::Done(outcome) => outcome,
        // Approve-on-Mac: drive the dialog here, where the AppHandle lives.
        FirstFrame::PairRequest {
            name,
            replaces,
            phone_id,
        } => handle_pair_request(&mut ws, &hub, &app, &name, replaces, &phone_id),
        FirstFrame::Relay {
            device_id,
            slug,
            phone_id,
        } => {
            crate::wslimit::signed_in(&mut ws);
            let name = hub.device_name(&device_id);
            note_presence(&hub, &app, &device_id, route);
            relay::run(&mut ws, &app, &device_id, &phone_id, &name, &slug, || {
                hub.refresh_live_devices();
                hub.inner.generation.load(Ordering::SeqCst) == generation
                    && hub.device_exists(&device_id)
            });
            note_presence(&hub, &app, &device_id, route);
            let _ = ws.close(None);
            let _ = ws.flush();
            return;
        }
        FirstFrame::Unpaired => {
            let _ = app.emit("remote-devices-changed", ());
            let _ = ws.close(None);
            let _ = ws.flush();
            return;
        }
    };
    let (device_id, on_screen) = match outcome {
        Some(outcome) => {
            if outcome.is_new_pairing() {
                crate::dailyping::step(crate::dailyping::Step::Phone);
                // A phone just paired — nudge any open Phone screen to refetch its
                // device list instead of waiting for the pane to remount.
                let _ = app.emit("remote-devices-changed", ());
            }
            outcome.into_device()
        }
        None => {
            let _ = ws.close(None);
            let _ = ws.flush();
            return;
        }
    };
    crate::wslimit::signed_in(&mut ws);

    let (tx, rx) = mpsc::sync_channel::<String>(OUT_QUEUE);
    // A clone of this client's outbound queue for slow handlers (network/AI git
    // ops) to reply through from a worker thread, so they never block this loop.
    let out = tx.clone();
    let waker = tx.clone();
    let Ok(watch) = InboundWatch::start(ws.get_ref().tcp(), move || {
        !matches!(waker.try_send(WAKE), Err(TrySendError::Disconnected(_)))
    }) else {
        let _ = ws.close(None);
        let _ = ws.flush();
        return;
    };
    let subs = Arc::new(Mutex::new(HashSet::new()));
    let away = Arc::new(away::Away::default());
    let conn_id = hub.inner.next_id.fetch_add(1, Ordering::SeqCst) + 1;
    // Before it counts as connected, so no alert is held back for an app that's away.
    hub.set_on_screen(&device_id, on_screen);
    hub.inner.clients.lock().unwrap().insert(
        conn_id,
        Client {
            tx,
            subs: subs.clone(),
            device_id: device_id.clone(),
            route,
            relayed: false,
            away: away.clone(),
        },
    );
    hub.inner.withdrawals.connected(&device_id);
    note_presence(&hub, &app, &device_id, route);
    let _ = ws.get_ref().tcp().set_write_timeout(Some(WRITE_TIMEOUT));

    // Per-connection watchers: working trees (keyed by project) and live service
    // logs (keyed by remote_service_logs::key). Local to this connection so they
    // stop deterministically on teardown below, which also covers device
    // revocation (the loop self-exits, then this scope drops).
    let mut watches: HashMap<String, RemoteWatch> = HashMap::new();

    // Any inbound frame — data, the phone's keepalive Ping, a Pong — counts as
    // life; read silence is the only signal a phone left without a RST.
    let mut last_read = Instant::now();
    let mut last_ping: Option<Instant> = None;
    let phone_id = hub.device_phone_id(&device_id);
    // The loop sleeps until a frame is queued for the phone, the phone sends
    // something (`watch`), or a second passes. What auth left buffered is read
    // first.
    let mut pace = Pace::new(POLL);
    let mut inbound = true;
    let mut woke = false;
    let mut awake = None;

    'main: loop {
        // A revoke in the other instance has to reach a phone that is connected
        // but idle, not only one that reconnects. Throttled process-wide to a read
        // every few seconds, so the tick below stays free of disk work — and it
        // gives up rather than wait on a save, since the drain is right behind it.
        hub.refresh_live_devices();
        // Retire on server restart or when this device is revoked.
        if hub.inner.generation.load(Ordering::SeqCst) != generation {
            break;
        }
        if !hub.device_exists(&device_id) {
            // Removed here, the phone drops this machine from its list too.
            if hub.inner.config.lock().unwrap().phone_revoked(&phone_id) {
                let _ = ws.write(Message::text(revoked_frame()));
            }
            break;
        }
        if inbound || watch.arrived() {
            inbound = false;
            // Everything the phone sent so far, read with the socket non-blocking
            // so the last read comes back at once instead of waiting for more.
            loop {
                let _ = ws.get_ref().tcp().set_nonblocking(true);
                let read = ws.read();
                let _ = ws.get_ref().tcp().set_nonblocking(false);
                match read {
                    Ok(msg) => {
                        last_read = Instant::now();
                        last_ping = None;
                        pace.hurry(last_read, crate::peer::QUICK_FOR);
                        if msg.is_close() {
                            break 'main;
                        }
                        if msg.is_text() {
                            if let Ok(txt) = msg.to_text() {
                                let txt = txt.to_string();
                                if handle_msg(
                                    &mut ws,
                                    &txt,
                                    &hub,
                                    &app,
                                    &subs,
                                    &device_id,
                                    &out,
                                    &mut watches,
                                    &away,
                                )
                                .is_err()
                                {
                                    break 'main;
                                }
                            }
                        }
                    }
                    Err(WsError::Io(ref e)) if nothing_yet(e.kind()) => {
                        break;
                    }
                    Err(_) => break 'main,
                }
            }
            // Answers to the phone's Pings, and replies handlers wrote directly.
            let _ = ws.flush();
            watch.resume();
            // Napped, this Mac would hand an open terminal or chat its output in
            // clumps seconds apart, so it stays awake while the phone shows one.
            let live = !away.is_away() && (!watches.is_empty() || !subs.lock().unwrap().is_empty());
            if live != awake.is_some() {
                awake = live.then(crate::appnap::hold);
            }
        }
        // Queued output and broadcasts.
        loop {
            match rx.try_recv() {
                Ok(s) if s.is_empty() => woke = true,
                Ok(s) => {
                    if ws.write(Message::text(s)).is_err() {
                        break 'main;
                    }
                    pace.wrote();
                }
                Err(TryRecvError::Empty) => break,
                Err(TryRecvError::Disconnected) => break 'main,
            }
        }
        if pace.due(Instant::now()) {
            let _ = ws.flush();
        }
        let silent = last_read.elapsed();
        if silent >= READ_SILENCE_DEAD {
            break;
        }
        if silent >= READ_SILENCE_PING
            && last_ping.map_or(true, |t| t.elapsed() >= READ_SILENCE_PING)
        {
            if ws.send(Message::Ping(tungstenite::Bytes::new())).is_err() {
                break;
            }
            last_ping = Some(Instant::now());
        }
        // A wake the drain took may be the watch's: its bytes are read at the top.
        if std::mem::take(&mut woke) {
            continue;
        }
        match pace.wait(&rx) {
            Woke::Frame(s) if !s.is_empty() => {
                if ws.write(Message::text(s)).is_err() {
                    break;
                }
                pace.wrote();
            }
            Woke::Frame(_) | Woke::Tick => {}
            Woke::Gone => break,
        }
    }

    // Stop this connection's working-tree watchers (dropping the map would also
    // end their threads, but flag them first to short-circuit any in-flight debounce).
    for (_, w) in watches.drain() {
        w.stop.store(true, Ordering::SeqCst);
    }
    away.close();
    let still_here = release_session(&hub, &app, conn_id, &device_id);
    // A socket that lingered after the phone moved networks closes late; the
    // newer connection is the one to record.
    if still_here {
        let _ = app.emit("remote-devices-changed", ());
    } else {
        hub.inner.away.lock().unwrap().remove(&device_id);
        note_presence(&hub, &app, &device_id, route);
    }
    let _ = ws.close(None);
    let _ = ws.flush();
}

/// Drop a finished connection, returning whether the same phone still has
/// another. Releases any terminal control the phone held so ownership transfers
/// back to a desktop window (or another presenter) instead of stranding on a
/// gone client. The control surface is keyed by device, not connection, so when
/// the same phone still has another live connection (it reconnected while this
/// one lingered), its control must survive this teardown. The single hold of the
/// clients lock covers every connection already in the map; a reconnect that
/// authenticated but hasn't inserted itself yet is invisible here, so the drop
/// still fires — harmlessly, since that connection re-claims the presenter slot
/// when it processes its own `sub`.
fn release_session(hub: &RemoteHub, app: &AppHandle, conn_id: u64, device_id: &str) -> bool {
    let owner = mobile_owner(hub, device_id);
    let (changed, still_here) = {
        let mut clients = hub.inner.clients.lock().unwrap();
        clients.remove(&conn_id);
        if clients.values().any(|c| c.device_id == device_id) {
            (Vec::new(), true)
        } else {
            let changed = app
                .state::<crate::control::ControlState>()
                .drop_surface(&owner);
            (changed, false)
        }
    };
    for (id, new_owner) in changed {
        crate::control::broadcast(app, &id, &new_owner);
    }
    still_here
}

/// A phone connected or left: stamp when and how, and let an open Phone
/// screen refresh its row.
fn note_presence(hub: &RemoteHub, app: &AppHandle, device_id: &str, route: Route) {
    let now = crate::status::now_millis();
    hub.update_config_opt(|cfg| crate::remotepresence::note_seen(cfg, device_id, route, now));
    let _ = app.emit("remote-devices-changed", ());
}

// --- auth / pairing ----------------------------------------------------------

enum AuthOutcome {
    Paired(String),
    Resumed { id: String, on_screen: bool },
}

impl AuthOutcome {
    fn is_new_pairing(&self) -> bool {
        matches!(self, AuthOutcome::Paired(_))
    }

    /// The device, and whether its app is on screen: it is unless the sign-in says not.
    fn into_device(self) -> (String, bool) {
        match self {
            AuthOutcome::Paired(id) => (id, true),
            AuthOutcome::Resumed { id, on_screen } => (id, on_screen),
        }
    }
}

/// The result of reading the first frame. `pair`/`auth` resolve inline (reply
/// already sent). `PairRequest` needs the AppHandle to drive the on-Mac approval
/// dialog, so it's handed back to `handle_conn` (which owns `app`) — keeping
/// `authenticate` itself free of any window/event dependency.
enum FirstFrame {
    Done(Option<AuthOutcome>),
    PairRequest {
        name: String,             // the phone's device name
        replaces: Option<String>, // the record this phone is re-pairing over
        phone_id: String,
    },
    /// A paired phone asking this Mac to carry it to one of the machines it
    /// connects to (remote/relay.rs). Its credential is already checked.
    Relay {
        device_id: String,
        slug: String,
        phone_id: String,
    },
    /// A paired phone that removed this machine from its own list. Its record is
    /// already gone; only an open Phone screen is left to tell.
    Unpaired,
}

/// The optional `replaces` field of a pair frame: the device id this phone was
/// last paired as, so a re-pair supersedes that record instead of leaving it
/// authorized forever. Older phones omit it and nothing is dropped.
fn replaced_device_id(v: &Value) -> Option<String> {
    v.get("replaces")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

/// The phone's own install id (Device::phone_id), empty from a phone that
/// predates it.
fn phone_id_of(v: &Value) -> String {
    v.get("phoneId")
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or_default()
        .chars()
        .take(64)
        .collect()
}

fn authenticate(ws: &mut ClientWs, hub: &RemoteHub) -> FirstFrame {
    let txt = loop {
        match ws.read() {
            Ok(m) if m.is_text() => match m.to_text() {
                Ok(t) => break t.to_string(),
                Err(_) => return FirstFrame::Done(None),
            },
            Ok(m) if m.is_close() => return FirstFrame::Done(None),
            Ok(_) => continue, // ping/pong/binary during handshake — keep waiting
            Err(_) => return FirstFrame::Done(None),
        }
    };
    let Ok(v) = serde_json::from_str::<Value>(&txt) else {
        return FirstFrame::Done(None);
    };
    match v.get("t").and_then(Value::as_str) {
        Some("pairRequest") => {
            let name = v.get("name").and_then(Value::as_str).unwrap_or("iPhone");
            FirstFrame::PairRequest {
                name: name.to_string(),
                replaces: replaced_device_id(&v),
                phone_id: phone_id_of(&v),
            }
        }
        Some("pair") => {
            let code = v.get("code").and_then(Value::as_str).unwrap_or_default();
            let name = v.get("name").and_then(Value::as_str).unwrap_or("device");
            match pair_device(hub, code, name, replaced_device_id(&v), &phone_id_of(&v)) {
                Ok((id, token)) => {
                    let _ = ws.send(Message::text(
                        hello(
                            hub,
                            json!({ "t": "paired", "deviceId": id, "token": token }),
                        )
                        .to_string(),
                    ));
                    FirstFrame::Done(Some(AuthOutcome::Paired(id)))
                }
                Err(why) => {
                    // The connection closes after a decline, so this delay bounds
                    // how fast one peer can guess codes.
                    if why == PairFailure::Rejected {
                        std::thread::sleep(WRONG_CODE_DELAY);
                    }
                    let _ = ws.send(Message::text(
                        json!({ "t": "error", "error": why.wire_error() }).to_string(),
                    ));
                    FirstFrame::Done(None)
                }
            }
        }
        Some("auth") => {
            let id = v
                .get("deviceId")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let token = v.get("token").and_then(Value::as_str).unwrap_or_default();
            // Pick up whatever the other instance paired (or revoked) since we
            // loaded, so a phone it just paired isn't turned away by this one.
            hub.refresh_devices();
            if check_device(hub, id, token) {
                hub.note_phone_id(id, &phone_id_of(&v));
                crate::agent_launch_modes::warm();
                let _ = ws.send(Message::text(
                    crate::wakeonlan::with_wake(hello(hub, json!({ "t": "ready" }))).to_string(),
                ));
                FirstFrame::Done(Some(AuthOutcome::Resumed {
                    id: id.to_string(),
                    on_screen: v.get("active").and_then(Value::as_bool).unwrap_or(true),
                }))
            } else {
                let _ = ws.send(Message::text(auth_refusal(hub, id, &phone_id_of(&v))));
                FirstFrame::Done(None)
            }
        }
        Some("unpair") => {
            let id = v
                .get("deviceId")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let token = v.get("token").and_then(Value::as_str).unwrap_or_default();
            hub.refresh_devices();
            let (reply, outcome) = match unpair_device(hub, id, token) {
                Ok(true) => (json!({ "t": "unpaired" }), FirstFrame::Unpaired),
                Ok(false) => (
                    json!({ "t": "error", "error": "unauthorized" }),
                    FirstFrame::Done(None),
                ),
                Err(_) => (
                    json!({ "t": "error", "error": "unpair unavailable" }),
                    FirstFrame::Done(None),
                ),
            };
            let _ = ws.send(Message::text(reply.to_string()));
            outcome
        }
        Some("relay") => {
            let id = v
                .get("deviceId")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let token = v.get("token").and_then(Value::as_str).unwrap_or_default();
            let slug = v.get("slug").and_then(Value::as_str).unwrap_or_default();
            hub.refresh_devices();
            if check_device(hub, id, token) {
                hub.note_phone_id(id, &phone_id_of(&v));
                FirstFrame::Relay {
                    device_id: id.to_string(),
                    slug: slug.to_string(),
                    phone_id: hub.device_phone_id(id),
                }
            } else {
                let _ = ws.send(Message::text(
                    json!({ "t": "error", "error": "unauthorized" }).to_string(),
                ));
                FirstFrame::Done(None)
            }
        }
        _ => FirstFrame::Done(None),
    }
}

/// Whether this machine can present the approve-on-Mac dialog at all. A host
/// running headless has a window server nobody is looking at, so the request
/// would sit unanswered for its whole window and then time out.
pub(crate) fn pair_requests_supported() -> bool {
    cfg!(target_os = "macos") || !crate::sys::headless()
}

/// The immediate refusal for a pair-by-approval request on a machine that can't
/// present one, or `None` when it can and the normal flow should run.
fn pair_request_refusal(supported: bool) -> Option<Value> {
    if supported {
        return None;
    }
    // `declined` (not a new reason) so phones that predate this read it as the
    // terminal refusal it is instead of retrying.
    Some(json!({
        "t": "pairDenied",
        "reason": "declined",
        "message": "Pairing this way needs someone at that machine to approve it. \
                    Scan its pairing code instead.",
    }))
}

/// How an approve-on-Mac request ended, driving the reply frame.
enum PairOutcome {
    Allow,
    Deny,
    Timeout,
    Gone, // the phone hung up before the user decided
}

/// Drive one approve-on-Mac pairing: show the dialog on the Mac, wait up to
/// `PAIR_APPROVE_WINDOW` for the user's decision (cancelling if the phone drops),
/// and reply per the resolution. On Allow this mints a device exactly as the
/// code-based pair path does (shared `mint_device`), so the post-`paired`
/// connection behaves identically.
fn handle_pair_request(
    ws: &mut ClientWs,
    hub: &RemoteHub,
    app: &AppHandle,
    name: &str,
    replaces: Option<String>,
    phone_id: &str,
) -> Option<AuthOutcome> {
    if let Some(frame) = pair_request_refusal(pair_requests_supported()) {
        let _ = ws.send(Message::text(frame.to_string()));
        return None;
    }
    let Some((request_id, match_code, rx)) = hub.begin_pair_request() else {
        let _ = ws.send(Message::text(
            json!({ "t": "pairDenied", "reason": "busy" }).to_string(),
        ));
        return None;
    };
    let _ = ws.send(Message::text(
        json!({ "t": "pairPending", "matchCode": match_code }).to_string(),
    ));
    // Surface the approval dialog and pull the window forward so the user sees it.
    let _ = app.emit(
        "remote-pair-request",
        json!({ "requestId": request_id, "name": name, "matchCode": match_code }),
    );
    if let Some(win) = app.get_window("main") {
        let _ = win.show();
        let _ = win.set_focus();
    }

    // Poll the decision channel and the socket together: a short read timeout lets
    // us notice the phone hanging up (so the dialog dismisses) without missing the
    // user's Allow/Deny.
    let _ = ws
        .get_ref()
        .tcp()
        .set_read_timeout(Some(Duration::from_millis(250)));
    let deadline = Instant::now() + PAIR_APPROVE_WINDOW;
    let outcome = loop {
        match rx.try_recv() {
            Ok(true) => break PairOutcome::Allow,
            Ok(false) => break PairOutcome::Deny,
            Err(TryRecvError::Disconnected) => break PairOutcome::Gone,
            Err(TryRecvError::Empty) => {}
        }
        if Instant::now() >= deadline {
            break PairOutcome::Timeout;
        }
        match ws.read() {
            Ok(m) if m.is_close() => break PairOutcome::Gone,
            Ok(_) => {}
            Err(WsError::Io(ref e))
                if e.kind() == std::io::ErrorKind::WouldBlock
                    || e.kind() == std::io::ErrorKind::TimedOut => {}
            Err(WsError::ConnectionClosed) | Err(WsError::AlreadyClosed) => {
                break PairOutcome::Gone
            }
            Err(_) => break PairOutcome::Gone,
        }
    };

    // Settle the request (idempotent if the command already took it) and let the
    // dialog close itself on the phone-side / timeout endings.
    hub.clear_pair_request(&request_id);
    let _ = app.emit(
        "remote-pair-request-resolved",
        json!({ "requestId": request_id }),
    );

    match outcome {
        PairOutcome::Allow => {
            let Some((id, token)) = mint_device_persisted(hub, name, replaces, phone_id) else {
                let _ = ws.send(Message::text(
                    json!({ "t": "pairDenied", "reason": "declined" }).to_string(),
                ));
                return None;
            };
            let _ = ws.send(Message::text(
                hello(
                    hub,
                    json!({ "t": "paired", "deviceId": id, "token": token }),
                )
                .to_string(),
            ));
            Some(AuthOutcome::Paired(id))
        }
        PairOutcome::Deny => {
            let _ = ws.send(Message::text(
                json!({ "t": "pairDenied", "reason": "declined" }).to_string(),
            ));
            None
        }
        PairOutcome::Timeout => {
            let _ = ws.send(Message::text(
                json!({ "t": "pairDenied", "reason": "timeout" }).to_string(),
            ));
            None
        }
        PairOutcome::Gone => None,
    }
}

fn normalize_code(s: &str) -> String {
    s.chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect::<String>()
        .to_uppercase()
}

/// Mint a device record (token + id) for a newly paired phone, pushing it onto
/// the config. The single token-issuing path shared by the code-based pair flow
/// and approve-on-Mac; the caller persists the config. `replaces` is the record
/// this phone was last paired as: dropping it in the same write is what keeps a
/// re-pair from leaving its predecessor's token authorized forever.
/// Someone at this machine (or a code they armed) let the phone in, so a removal
/// recorded for it no longer stands.
fn mint_device(
    cfg: &mut RemoteConfig,
    name: &str,
    replaces: Option<&str>,
    phone_id: &str,
) -> (String, String) {
    let token = gen_token();
    // Stamp the pairing flavor's server id so push scoping later routes only this
    // flavor's alerts to this device; ensure the id exists first (start() normally
    // minted it, but be robust if pairing races startup).
    cfg.ensure_server_id();
    let paired_server_id = Some(cfg.flavor_server_id());
    let device = Device {
        id: uuid::Uuid::new_v4().to_string(),
        name: name.chars().take(64).collect(),
        token_hash: sha256_hex(token.as_bytes()),
        created_at: crate::status::now_millis(),
        paired_server_id,
        phone_id: phone_id.to_string(),
        ..Default::default()
    };
    cfg.revoked_phones.retain(|p| p != phone_id);
    let mut device = device;
    let id = device.id.clone();
    if let Some(old) = replaces {
        // A phone pairing again keeps the name it was given here.
        if let Some(prev) = cfg.devices.iter().find(|d| d.id == old) {
            device.alias = prev.alias.clone();
        }
        cfg.devices.retain(|d| d.id != old);
    }
    cfg.devices.push(device);
    (id, token)
}

/// Mint and persist a device outside the pairing-code flow (approve-on-Mac).
/// `None` when the credential could not be stored — handing one out that no
/// later `auth` can match would just strand the phone.
fn mint_device_persisted(
    hub: &RemoteHub,
    name: &str,
    replaces: Option<String>,
    phone_id: &str,
) -> Option<(String, String)> {
    hub.update_config(|cfg| mint_device(cfg, name, replaces.as_deref(), phone_id))
}

/// Why a pairing attempt handed out no credential. The phone acts on the two very
/// differently: a rejected code means try again with a fresh one, while an
/// unusable settings file is nothing the phone can fix by re-pairing.
#[derive(Debug, PartialEq, Eq)]
enum PairFailure {
    Rejected,
    Expired,
    Unavailable,
    /// Another Mac asked for the code on behalf of a phone removed here.
    Revoked,
}

impl PairFailure {
    /// The `error` text sent to the phone. All are plain readable phrases, since
    /// a phone that predates one shows unknown error text as it is. An expired
    /// code wires as the documented "pairing rejected" — the phone's remedy (ask
    /// the Mac for a fresh code) is the same.
    fn wire_error(&self) -> &'static str {
        match self {
            PairFailure::Rejected | PairFailure::Expired => "pairing rejected",
            PairFailure::Unavailable => "pairing unavailable",
            PairFailure::Revoked => "revoked",
        }
    }
}

/// Whether an armed pairing code is past `PAIRING_CODE_TTL`. An `armed_at` of 0
/// means unstamped, which is never read as expired — see `stamp_pairing_code`.
fn pairing_code_expired(armed_at: i64) -> bool {
    armed_at != 0
        && crate::status::now_millis().saturating_sub(armed_at)
            > PAIRING_CODE_TTL.as_millis() as i64
}

/// Start the life of an armed-but-unstamped code, so the TTL has something to
/// run from. `armed_at == 0` is not evidence of age: it is also what an instance
/// on the previous release leaves behind, since it rewrites this shared file
/// (dev and prod both use ~/.lpm/remote.json) preserving `pairing_code` while
/// dropping a field it doesn't know — which would otherwise burn a code armed
/// seconds ago. Returns whether anything changed.
fn stamp_pairing_code(cfg: &mut RemoteConfig) -> bool {
    if cfg.pairing_code.is_empty() || cfg.pairing_code_armed_at != 0 {
        return false;
    }
    cfg.pairing_code_armed_at = crate::status::now_millis();
    true
}

/// Reconcile the armed pairing code with the clock at startup: one that expired
/// while nobody tried to redeem it is cleared so it doesn't sit armed in
/// remote.json across restarts, and an unstamped one is stamped now. The
/// pre-check avoids a read-modify-write on the common no-code path, and the
/// closure re-checks against the state on disk.
fn sweep_pairing_code(hub: &RemoteHub) {
    let interesting = {
        let cfg = hub.inner.config.lock().unwrap();
        !cfg.pairing_code.is_empty()
            && (cfg.pairing_code_armed_at == 0 || pairing_code_expired(cfg.pairing_code_armed_at))
    };
    if !interesting {
        return;
    }
    hub.update_config_opt(|cfg| {
        if cfg.pairing_code.is_empty() {
            return None;
        }
        if pairing_code_expired(cfg.pairing_code_armed_at) {
            cfg.pairing_code.clear();
            cfg.pairing_code_armed_at = 0;
            return Some(());
        }
        stamp_pairing_code(cfg).then_some(())
    });
}

fn pair_device(
    hub: &RemoteHub,
    code: &str,
    name: &str,
    replaces: Option<String>,
    phone_id: &str,
) -> Result<(String, String), PairFailure> {
    // The code is validated against the state on disk, so a code the other
    // instance already consumed can't be redeemed a second time here. A wrong
    // code declines the update outright: anything that can reach the port can send
    // one, and it must not cost a write of a file this process shares (which also
    // discards the stamp below — the next correct attempt re-stamps). An expired
    // code is the exception — its clear must persist so it stops sitting armed in
    // the shared file, and that write happens at most once per armed code.
    let mut spent = hub.inner.spent_code.lock().unwrap();
    let missed = spent
        .as_ref()
        .and_then(|s| s.paired_as(code, phone_id))
        .map(str::to_string);
    let mut again = false;
    let saved = hub.update_config_result(|cfg| {
        if let Some(old) = missed.filter(|id| cfg.devices.iter().any(|d| d.id == *id)) {
            again = true;
            return Some(Ok(mint_device(cfg, name, Some(&old), phone_id)));
        }
        let expected = normalize_code(&cfg.pairing_code);
        if expected.is_empty() {
            return None;
        }
        stamp_pairing_code(cfg);
        if pairing_code_expired(cfg.pairing_code_armed_at) {
            cfg.pairing_code.clear();
            cfg.pairing_code_armed_at = 0;
            return Some(Err(PairFailure::Expired));
        }
        if !ct_eq(expected.as_bytes(), normalize_code(code).as_bytes()) {
            return None;
        }
        let by_peer = std::mem::take(&mut cfg.pairing_code_by_peer);
        cfg.pairing_code.clear(); // single use — the next device needs a fresh code
        cfg.pairing_code_armed_at = 0;
        if by_peer && cfg.phone_revoked(phone_id) {
            return Some(Err(PairFailure::Revoked));
        }
        Some(Ok(mint_device(cfg, name, replaces.as_deref(), phone_id)))
    });
    match saved {
        Ok(Some(Ok(pair))) => {
            match spent.as_mut().filter(|_| again) {
                Some(s) => s.paired_again(&pair.0),
                None => *spent = Some(spent_code::SpentCode::new(code, phone_id, &pair.0)),
            }
            Ok(pair)
        }
        Ok(Some(Err(why))) => Err(why),
        Ok(None) => Err(PairFailure::Rejected),
        Err(_) => Err(PairFailure::Unavailable),
    }
}

/// Why `auth` failed: `revoked` when this machine removed the phone, so it drops
/// the machine from its own list; `unauthorized` for any other missing record.
fn auth_refusal(hub: &RemoteHub, id: &str, phone_id: &str) -> String {
    if !hub.device_exists(id) && hub.inner.config.lock().unwrap().phone_revoked(phone_id) {
        revoked_frame()
    } else {
        json!({ "t": "error", "error": "unauthorized" }).to_string()
    }
}

fn revoked_frame() -> String {
    json!({ "t": "error", "error": "revoked" }).to_string()
}

fn check_device(hub: &RemoteHub, id: &str, token: &str) -> bool {
    token_ok(&hub.inner.config.lock().unwrap().devices, id, token)
}

/// Whether `devices` holds `id` with this bearer token: what `auth` checks, and
/// what the login helper checks the same way (linkhelper.rs).
pub(crate) fn token_ok(devices: &[crate::remotestore::Device], id: &str, token: &str) -> bool {
    if id.is_empty() || token.is_empty() {
        return false;
    }
    let want = sha256_hex(token.as_bytes());
    devices
        .iter()
        .any(|d| d.id == id && ct_eq(d.token_hash.as_bytes(), want.as_bytes()))
}

// --- request dispatch --------------------------------------------------------

/// Where a phone session's direct replies go: its own socket, or the queue of
/// a session relayed here over a peer link (remote/relayed.rs).
trait PhoneSink {
    fn send_text(&mut self, text: String) -> Result<(), ()>;
}

impl PhoneSink for ClientWs {
    fn send_text(&mut self, text: String) -> Result<(), ()> {
        self.send(Message::text(text)).map_err(|_| ())
    }
}

fn send(ws: &mut dyn PhoneSink, val: Value) -> Result<(), ()> {
    ws.send_text(val.to_string())
}

fn result_reply(kind: &str, r: Result<(), String>) -> Value {
    match r {
        Ok(()) => json!({ "t": kind, "ok": true }),
        Err(e) => json!({ "t": kind, "ok": false, "error": e }),
    }
}

/// `result_reply` with what was asked to start, so the phone can say under it why
/// it didn't.
fn start_reply(kind: &str, name: &str, service: Option<&str>, r: Result<(), String>) -> Value {
    let mut reply = result_reply(kind, r);
    reply["name"] = json!(name);
    if let Some(service) = service {
        reply["service"] = json!(service);
    }
    reply
}

/// The `limits`/`limits-changed` payload: the agent usage-limit snapshot plus
/// whether Claude reporting is switched on for this Mac. Without the flag the
/// phone cannot tell "off here" from "no Claude session yet". `now` is this
/// Mac's wall clock in millis, and it anchors `updatedAt` alone: that stamp is
/// ours, while each window's `resetsAt` is copied verbatim from the tool's own
/// servers. A phone that shifted `resetsAt` by the same offset would hide a live
/// window whenever this Mac runs fast, and keep a turned-over one whenever it
/// runs slow.
fn limits_frame(limits: Value, claude_enabled: bool) -> Value {
    json!({
        "limits": limits,
        "claudeEnabled": claude_enabled,
        "now": crate::status::now_millis(),
    })
}

/// The Claude reporting switch, mirrored in memory. Nothing that builds a frame
/// may re-read it from settings: the desktop persists the flag *after* the apply
/// command returns, so a meter update landing inside that window would fan out
/// the stale value and leave the phone showing meters that never update again.
/// Keeping it here also takes disk I/O off the per-agent-turn push path.
static CLAUDE_LIMITS_ENABLED: AtomicBool = AtomicBool::new(false);

/// Seed the mirror from the persisted flag. Runs on every startup, enabled or
/// not, before any listener can push.
fn seed_claude_limits_enabled() {
    let enabled = config::load_settings()
        .get("claudeLimitsEnabled")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    CLAUDE_LIMITS_ENABLED.store(enabled, Ordering::Relaxed);
}

fn limits_payload(app: &AppHandle, snapshot: Option<Value>) -> Value {
    let limits = snapshot.unwrap_or_else(|| limits_snapshot(app));
    limits_frame(limits, CLAUDE_LIMITS_ENABLED.load(Ordering::Relaxed))
}

fn limits_snapshot(app: &AppHandle) -> Value {
    let store = app.state::<Arc<crate::agent_limits::AgentLimitsStore>>();
    crate::agent_limits::drop_stale_logins(app, &store);
    serde_json::to_value(store.snapshot()).unwrap_or_else(|_| json!({}))
}

/// Record the Claude reporting switch and fan it out the instant it is applied
/// on the Mac, so a phone with the Usage screen open doesn't keep rendering
/// meters that are no longer being updated (or stay on the "off here" panel
/// after it was turned on). The mirror is updated before the client guard: with
/// no phone attached there is nothing to push, but the next push must still
/// carry the new state.
pub fn set_claude_limits_enabled(app: &AppHandle, enabled: bool) {
    CLAUDE_LIMITS_ENABLED.store(enabled, Ordering::Relaxed);
    let Some(hub) = app.try_state::<RemoteHub>() else {
        return;
    };
    if !has_clients(hub.inner()) {
        return;
    }
    let mut frame = limits_frame(limits_snapshot(app), enabled);
    frame["t"] = json!("limits-changed");
    broadcast(hub.inner(), frame);
}

/// `gitCommit`'s reply: a hook that stopped the commit comes back as
/// `hookFailure` beside the same text in `error`, for the phone's hook panel,
/// with the project's folder, which the paths in its output start with.
fn commit_reply(project: &str, root: &str, r: Result<(), crate::githook::Stopped>) -> Value {
    use crate::githook::Stopped;
    let (r, hook) = match r {
        Ok(()) => (Ok(()), None),
        Err(Stopped::Hook(failure)) => (Err(failure.message()), Some(failure)),
        Err(Stopped::Other(e)) => (Err(e), None),
    };
    let mut reply = git_result_reply("gitCommit", project, r);
    if let Some(failure) = hook {
        reply["hookFailure"] = json!(failure);
        reply["hookFailure"]["root"] = json!(root);
    }
    reply
}

/// Like `result_reply` but echoes the `project` the phone addressed, so a reply
/// can be matched to its request even with several projects in flight.
pub(crate) fn git_result_reply(kind: &str, project: &str, r: Result<(), String>) -> Value {
    match r {
        Ok(()) => json!({ "t": kind, "project": project, "ok": true }),
        Err(e) => json!({ "t": kind, "project": project, "ok": false, "error": e }),
    }
}

const GIT_DIFF_CAP: usize = 400 * 1024; // per-file diff byte cap sent to the phone

/// One file of a batch diff as the phone reads it: its error, or the diff capped,
/// with git's `Binary files … differ` / `GIT binary patch` marker surfaced as
/// binary with no body.
pub(crate) fn diff_entry(e: &crate::git::BatchDiff) -> Value {
    if let Some(error) = &e.error {
        return json!({ "path": e.path, "error": error });
    }
    if e.diff
        .lines()
        .any(|l| l.starts_with("Binary files ") || l.starts_with("GIT binary patch"))
    {
        return json!({ "path": e.path, "diff": "", "binary": true, "truncated": false });
    }
    let (diff, truncated) = cap_git_diff(&e.diff);
    json!({ "path": e.path, "diff": diff, "binary": false, "truncated": truncated })
}

/// Cap a diff at ~400 KB, truncating at a line boundary so the phone never
/// receives a half-line. Returns (text, truncated).
pub(crate) fn cap_git_diff(diff: &str) -> (String, bool) {
    if diff.len() <= GIT_DIFF_CAP {
        return (diff.to_string(), false);
    }
    let bytes = diff.as_bytes();
    let mut cut = GIT_DIFF_CAP.min(bytes.len());
    while cut > 0 && bytes[cut - 1] != b'\n' {
        cut -= 1;
    }
    if cut == 0 {
        // A single line longer than the cap: fall back to the nearest char boundary.
        cut = GIT_DIFF_CAP.min(bytes.len());
        while cut > 0 && !diff.is_char_boundary(cut) {
            cut -= 1;
        }
    }
    (diff[..cut].to_string(), true)
}

/// AI generation options (CLI, model, effort, fast) from persisted settings,
/// mirroring the desktop's git panel: `aiCli` defaults to "claude", the rest empty.
pub(crate) fn git_ai_opts() -> (String, String, String, bool) {
    let s = config::load_settings();
    let cli = s
        .get("aiCli")
        .and_then(Value::as_str)
        .filter(|c| !c.is_empty())
        .unwrap_or("claude")
        .to_string();
    let model = s
        .get("aiModel")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let effort = s
        .get("aiEffort")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let fast = s.get("aiFast").and_then(Value::as_bool).unwrap_or(false);
    (cli, model, effort, fast)
}

/// A persisted git-options object (e.g. `gitPull`/`gitFetch`/`gitPush`), or an
/// empty object when unset — the base for the flag builders below, which mirror
/// the desktop's gitOptions.ts so the phone's Pull/Fetch/Push behave identically.
fn git_settings(key: &str) -> Value {
    config::load_settings()
        .get(key)
        .cloned()
        .unwrap_or_else(|| json!({}))
}

/// Pull strategy + flags from `gitPull`, mirroring normalizeGitPull/pullFlags:
/// strategy defaults to "ff" (valid: ff | ff-only | rebase), `--autostash` and
/// `--no-verify` per their bools.
pub(crate) fn git_pull_opts() -> (String, Vec<String>) {
    let o = git_settings("gitPull");
    let strategy = match o.get("strategy").and_then(Value::as_str) {
        Some(s @ ("ff" | "ff-only" | "rebase")) => s.to_string(),
        _ => "ff".to_string(),
    };
    let mut flags = Vec::new();
    if o.get("autostash").and_then(Value::as_bool).unwrap_or(false) {
        flags.push("--autostash".to_string());
    }
    if o.get("noVerify").and_then(Value::as_bool).unwrap_or(false) {
        flags.push("--no-verify".to_string());
    }
    (strategy, flags)
}

/// Fetch flags from `gitFetch`, mirroring fetchFlags: `--all`/`--prune` default
/// on, `--prune-tags`/`--tags` default off.
fn git_fetch_flags() -> Vec<String> {
    let o = git_settings("gitFetch");
    let b = |k: &str, d: bool| o.get(k).and_then(Value::as_bool).unwrap_or(d);
    let mut flags = Vec::new();
    if b("all", true) {
        flags.push("--all".to_string());
    }
    if b("prune", true) {
        flags.push("--prune".to_string());
    }
    if b("pruneTags", false) {
        flags.push("--prune-tags".to_string());
    }
    if b("tags", false) {
        flags.push("--tags".to_string());
    }
    flags
}

/// Push flags from `gitPush`, mirroring pushFlags: `--force-with-lease` when
/// mode is "force-with-lease" (default "default"), `--no-verify`/`--tags` off.
pub(crate) fn git_push_flags() -> Vec<String> {
    let o = git_settings("gitPush");
    let mut flags = Vec::new();
    if o.get("mode").and_then(Value::as_str) == Some("force-with-lease") {
        flags.push("--force-with-lease".to_string());
    }
    if o.get("noVerify").and_then(Value::as_bool).unwrap_or(false) {
        flags.push("--no-verify".to_string());
    }
    if o.get("tags").and_then(Value::as_bool).unwrap_or(false) {
        flags.push("--tags".to_string());
    }
    flags
}

/// A cheap working-tree fingerprint for a changed file, so the phone can tell
/// whether a file's diff is stale between snapshots without refetching it:
/// `"<size>-<mtime_nanos>"` for a file on disk, `"gone"` for a missing path (a
/// deleted file), `"0"` on any other metadata error (the phone treats an
/// unknown/changed stamp as stale, so always-refetch is the safe degradation).
/// The `git` reply puts HEAD after it: a commit of only some of the file's changes
/// leaves the file as it is and still changes its diff.
fn file_stamp(cwd: &str, path: &str) -> String {
    match std::fs::metadata(std::path::Path::new(cwd).join(path)) {
        Ok(m) => {
            let nanos = m
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_nanos())
                .unwrap_or(0);
            format!("{}-{}", m.len(), nanos)
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => "gone".to_string(),
        Err(_) => "0".to_string(),
    }
}

// --- live working-tree watch (per connection) --------------------------------

/// One watch for a single phone connection: a project's filesystem watcher, a
/// service pane's log poller, or a dictation take (no watcher; `stop` alone ends
/// those two). Dropping a filesystem watch closes the notify channel, which ends
/// the debounce thread; the `stop` flag is an explicit belt-and-suspenders for the
/// mid-debounce window.
#[derive(Default)]
struct RemoteWatch {
    stop: Arc<AtomicBool>,
    _watcher: Option<notify::RecommendedWatcher>,
    take: Option<dictation::Take>,
    /// For a conversation's watch: what the phone holds from before its list.
    kept: Option<mpsc::Sender<crate::agent_conversation_kept::Kept>>,
}

/// Watch a project's working tree for this connection and push a debounced
/// `git-changed` frame to the client's outbound queue on each burst of changes,
/// so the phone's review screen refreshes while an agent edits. Mirrors git.rs's
/// start_watching_project (same should_ignore filter + DEBOUNCE coalescing), but
/// delivers over the wire instead of the app event bus. The push carries no
/// payload beyond the project — the phone re-requests `git` + the diffs it wants.
fn start_git_watch(
    cwd: &str,
    project: &str,
    out: &SyncSender<String>,
    away: Arc<away::Away>,
) -> Result<RemoteWatch, String> {
    use notify::{RecursiveMode, Watcher};

    // FSEvents delivers canonical paths; canonicalize so should_ignore's strip_prefix matches.
    let path = std::fs::canonicalize(cwd)
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_else(|_| cwd.to_string());

    let stop = Arc::new(AtomicBool::new(false));
    let (tx, rx) = mpsc::channel::<()>();
    let root = path.clone();
    let outside = crate::gitoutside::OutsideGit::of(&root);
    let git = outside.clone();
    let mut watcher = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
        if let Ok(ev) = res {
            if crate::watchfilter::is_read_only(&ev) {
                return;
            }
            for p in &ev.paths {
                let full = p.to_string_lossy();
                if !crate::git::should_ignore(&root, &full)
                    || git.as_ref().is_some_and(|g| g.moved(&full))
                {
                    let _ = tx.send(());
                    break;
                }
            }
        }
    })
    .map_err(|e| e.to_string())?;
    watcher
        .watch(std::path::Path::new(&path), RecursiveMode::Recursive)
        .map_err(|e| e.to_string())?;
    if let Some(git) = outside {
        git.watch(&mut watcher);
    }

    let (project, out, thread_stop) = (project.to_string(), out.clone(), stop.clone());
    std::thread::spawn(move || loop {
        if rx.recv().is_err() {
            return; // watcher dropped (connection torn down / unwatched)
        }
        if thread_stop.load(Ordering::SeqCst) {
            return;
        }
        // Coalesce a burst of edits into one push after DEBOUNCE of quiet.
        loop {
            match rx.recv_timeout(crate::git::DEBOUNCE) {
                Ok(_) => continue,
                Err(mpsc::RecvTimeoutError::Timeout) => break,
                Err(mpsc::RecvTimeoutError::Disconnected) => return,
            }
        }
        if thread_stop.load(Ordering::SeqCst) {
            return;
        }
        // Overflow-drop like the rest of the outbound path: a full queue means the
        // phone is behind and will re-seed; the next burst pushes again.
        if away.git_changed(&project) {
            let _ = out.try_send(json!({ "t": "git-changed", "project": project }).to_string());
        }
    });

    Ok(RemoteWatch {
        stop,
        _watcher: Some(watcher),
        ..Default::default()
    })
}

/// The conversations live in `project`'s tabs, as session id → tab id.
fn open_agent_sessions(hub: &RemoteHub, project: &str) -> HashMap<String, String> {
    let ids = hub
        .inner
        .tree_ids
        .lock()
        .unwrap()
        .get(project)
        .cloned()
        .unwrap_or_default();
    let sessions = hub.inner.agent_sessions.lock().unwrap();
    let open = ids
        .iter()
        .filter_map(|id| sessions.get(id).map(|s| (s.session_id.clone(), id.clone())))
        .collect();
    crate::remote_agents::with_resumed(open, &ids)
}

/// Starts a saved to-do the way a phone's Run does: `lpm todo run`.
pub(crate) fn run_todo(app: &AppHandle, v: &Value) -> Result<(), String> {
    todos::run(&app.state::<RemoteHub>(), app, v)
}

/// Queue a phone run-action/new-terminal request and wake the main window's
/// listener. Delivery is pull-based (remote_take_run_actions) so a request
/// that lands before the listener is mounted is picked up on mount instead of
/// being lost with a fire-and-forget emit.
fn queue_run_action(hub: &RemoteHub, app: &AppHandle, req: Value) {
    hub.inner.pending_run_actions.lock().unwrap().push(req);
    let _ = app.emit("remote-run-action", ());
}

/// Opens a tab in a project the way a phone's run action does, for something on
/// this computer that no window asked for.
pub(crate) fn request_run_action(app: &AppHandle, req: Value) {
    queue_run_action(&app.state::<RemoteHub>(), app, req);
}

/// What the project's own config would put into its empty shared file.
fn own_setup(project: &str) -> Value {
    let target = config::peek_parent(project).unwrap_or_else(|| project.to_string());
    let own = std::fs::read_to_string(config::project_path(&target)).unwrap_or_default();
    crate::sharedsetup::shared_setup(&own)
}

/// Build the `readConfig` reply for one layer. Project/global missing files read
/// as empty (blank canvas, `available:true`); the repo layer is unavailable for
/// SSH/rootless projects (`available:false`). Mirrors config_cmds' read logic.
fn read_config_reply(project: &str, layer: &str) -> Value {
    let ok = |content: String, available: bool| {
        json!({ "t": "readConfig", "ok": true, "project": project, "layer": layer,
        "content": content, "available": available })
    };
    let err = |e: String| json!({ "t": "readConfig", "ok": false, "project": project, "layer": layer, "error": e });
    let read = |path: std::path::PathBuf| match std::fs::read_to_string(&path) {
        Ok(s) => ok(s, true),
        Err(ref e) if e.kind() == std::io::ErrorKind::NotFound => ok(String::new(), true),
        Err(e) => err(e.to_string()),
    };
    match layer {
        "project" => {
            let target = config::peek_parent(project).unwrap_or_else(|| project.to_string());
            read(config::project_path(&target))
        }
        "repo" => match crate::config_cmds::repo_config_path(project) {
            Ok(path) => {
                let mut reply = read(path);
                if reply["content"]
                    .as_str()
                    .is_some_and(|text| text.trim().is_empty())
                {
                    reply["setup"] = own_setup(project);
                }
                reply
            }
            Err(_) => ok(String::new(), false),
        },
        "global" => read(config::global_path()),
        _ => err("unknown config layer".into()),
    }
}

/// Persist one raw YAML layer via the shared config_cmds writers (same
/// duplicate-parent + rename routing the desktop uses; those emit
/// `projects-changed` on success). `name` echoes the possibly-renamed project
/// for the project layer, else the input project.
fn save_config_reply(app: &AppHandle, project: &str, layer: &str, content: String) -> Value {
    let result: Result<String, String> = match layer {
        "project" => crate::config_cmds::write_project_config(app, project.to_string(), content),
        "repo" => crate::config_cmds::write_repo_config(app, project, &content)
            .map(|()| project.to_string()),
        "global" => {
            crate::config_cmds::write_global_config(app, &content).map(|()| project.to_string())
        }
        _ => Err("unknown config layer".into()),
    };
    match result {
        Ok(name) => json!({ "t": "saveConfig", "ok": true, "project": project,
        "layer": layer, "name": name }),
        Err(e) => json!({ "t": "saveConfig", "ok": false, "project": project,
        "layer": layer, "name": project, "error": e }),
    }
}

fn handle_msg(
    ws: &mut dyn PhoneSink,
    txt: &str,
    hub: &RemoteHub,
    app: &AppHandle,
    subs: &Arc<Mutex<HashSet<String>>>,
    device_id: &str,
    out: &SyncSender<String>,
    watches: &mut HashMap<String, RemoteWatch>,
    away: &Arc<away::Away>,
) -> Result<(), ()> {
    let v: Value = match serde_json::from_str(txt) {
        Ok(v) => v,
        Err(_) => return Ok(()),
    };
    let t = v.get("t").and_then(Value::as_str).unwrap_or_default();
    let str_field = |k: &str| v.get(k).and_then(Value::as_str).map(str::to_string);

    match t {
        "ping" => send(ws, json!({ "t": "pong" }))?,
        "presence" => {
            let active = v.get("active").and_then(Value::as_bool).unwrap_or(true);
            hub.set_on_screen(device_id, active);
            if active {
                away::come_back(hub, away, subs, out);
            } else {
                if away::may_hold(&v) {
                    away.leave();
                }
                live::schedule(hub, app);
            }
        }
        // The palette rides along with the list so the phone's Status menu can
        // offer the user's own statuses without a second round trip. The host
        // resolves the defaults, so the phone gets the list it would see on the
        // Mac. The wire names predate statuses.json and stay as they are.
        "projects" => {
            let statuses = config::load_work_statuses();
            let settings = config::load_settings();
            let array = |k: &str| {
                statuses
                    .get(k)
                    .filter(|v| v.is_array())
                    .cloned()
                    .unwrap_or_else(|| json!([]))
            };
            send(
                ws,
                json!({
                    "t": "projects",
                    "projects": list_projects_json(app),
                    "workStatuses": array("custom"),
                    "workStatusOrder": array("order"),
                    "autoPullMode": crate::gitautopull::auto_pull_mode(),
                    "seenAgentsShown": crate::status::seen::seen_shown(&settings),
                    "keepFinishedAgents": crate::status::seen::keeps_finished(&settings),
                    "videoQuality": crate::answervideo::usual_quality(),
                }),
            )?
        }
        "sidebar" => send(ws, sidebar_reply(json!({ "t": "sidebar" })))?,
        // Sidebar folder management, mirroring the desktop's applySidebarLayout
        // (groups.json + settings.json sidebarOrder/projectOrder). Each op writes
        // both files, emits `projects-changed` plus `sidebar-changed` so the
        // desktop webview re-reads the layout it holds in memory (without it, the
        // desktop's next save overwrites the phone's change from a stale copy),
        // and replies the fresh sidebar so the requesting phone re-renders. Local
        // config ops — no main window needed.
        // `sidebarCreateFolder`/`RenameFolder`/`DeleteFolder`/`MoveProject`, and
        // `sidebarPin`, the desktop's Pin to top / Unpin (settings.json only, so
        // `sidebar-changed` alone: pins ride on the sidebar, not the project list).
        "sidebarCreateFolder"
        | "sidebarRenameFolder"
        | "sidebarDeleteFolder"
        | "sidebarMoveProject"
        | "sidebarPin" => {
            let r = match t {
                "sidebarPin" => crate::remote_pins::set_pinned(
                    &str_field("project").unwrap_or_default(),
                    v.get("pinned").and_then(Value::as_bool) != Some(false),
                ),
                "sidebarCreateFolder" => {
                    sidebar_create_folder(&str_field("name").unwrap_or_default())
                }
                "sidebarRenameFolder" => sidebar_rename_folder(
                    str_field("id").as_deref(),
                    &str_field("name").unwrap_or_default(),
                    &str_field("newName").unwrap_or_default(),
                ),
                "sidebarDeleteFolder" => sidebar_delete_folder(
                    str_field("id").as_deref(),
                    &str_field("name").unwrap_or_default(),
                ),
                _ => sidebar_move_project(
                    &str_field("project").unwrap_or_default(),
                    str_field("folderId").as_deref(),
                    str_field("folder").as_deref(),
                ),
            };
            match r {
                Ok(()) => {
                    if t != "sidebarPin" {
                        let _ = app.emit("projects-changed", ());
                    }
                    let _ = app.emit("sidebar-changed", ());
                    send(ws, sidebar_reply(json!({ "t": t, "ok": true })))?;
                }
                Err(e) => send(ws, json!({ "t": t, "ok": false, "error": e }))?,
            }
        }
        // Read a project file's text for the phone's file viewer. Confined to the
        // project root (traversal/symlinks resolving outside are rejected), capped at
        // ~1MB with a `truncated` flag, and refused for non-UTF-8 (binary) content.
        // fs work runs on a worker thread and replies via the out-queue.
        "readFile" => {
            let project = str_field("project").unwrap_or_default();
            let path = str_field("path").unwrap_or_default();
            match config::project_root(&project) {
                Ok((cwd, _)) => {
                    let out = out.clone();
                    std::thread::spawn(move || {
                        let _ = out.try_send(read_project_file(&cwd, &project, &path).to_string());
                    });
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "file", "project": project, "path": path, "ok": false, "error": e }),
                )?,
            }
        }
        // A link's site icon for the About links on a project row. Fetched (or
        // read from the cache) by the Mac, so the phone asks no site itself.
        "linkIcon" => {
            let url = str_field("url").unwrap_or_default();
            let out = out.clone();
            std::thread::spawn(move || {
                let icon = crate::link_icons::icon_for(&url);
                let reply = json!({ "t": "linkIcon", "url": url, "icon": icon });
                let _ = out.try_send(reply.to_string());
            });
        }
        // One byte range of any file for the phone's preview (a path tapped in a
        // terminal). The phone keeps a few ranges in flight and reassembles them;
        // each reply carries size + mtime so it can tell the file changed under it.
        "fileChunk" => {
            let project = str_field("project").unwrap_or_default();
            let path = str_field("path").unwrap_or_default();
            let page = str_field("page").filter(|page| !page.is_empty());
            let git = v.get("git").filter(|git| git.is_object()).cloned();
            let offset = v.get("offset").and_then(Value::as_u64).unwrap_or(0);
            let length = v
                .get("length")
                .and_then(Value::as_u64)
                .unwrap_or(crate::phonefile::MAX_CHUNK);
            let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
            let out = out.clone();
            std::thread::spawn(move || {
                let reply = match git {
                    Some(git) => {
                        git_pictures::chunk_reply(&project, &path, &git, offset, length, req_id)
                    }
                    None => crate::phonefile::chunk_reply(
                        &project,
                        &path,
                        page.as_deref(),
                        offset,
                        length,
                        req_id,
                    ),
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        "stats" => {
            // Local agent token-usage stats (the desktop Stats page). Scanning the
            // Claude/Codex history files is slow, so run it off the read loop and
            // reply through the async out-queue rather than blocking this socket.
            // `machine` picks a paired computer, or "all" of them added together;
            // without it, this one alone and scanned afresh, as before it existed.
            let days = v.get("days").and_then(Value::as_i64).unwrap_or(30);
            let picked = v.get("machine").and_then(Value::as_str);
            let machine = picked
                .unwrap_or(crate::agent_usage_machines::LOCAL)
                .to_string();
            let fresh = v
                .get("fresh")
                .and_then(Value::as_bool)
                .unwrap_or(picked.is_none());
            let peers = app
                .try_state::<crate::peerclient::PeerClientHub>()
                .map(|s| s.inner().clone());
            let out = out.clone();
            std::thread::spawn(move || {
                let usage = crate::agent_usage_machines::machines_usage(
                    peers.as_ref(),
                    days,
                    &machine,
                    fresh,
                );
                let reply = match usage
                    .and_then(|u| serde_json::to_value(u).map_err(|e| e.to_string()))
                {
                    Ok(Value::Object(mut fields)) => {
                        if let Some(stats) = fields.get_mut("stats") {
                            crate::agent_usage_detail::strip_for_phone(stats);
                        }
                        fields.insert("t".into(), json!("stats"));
                        fields.insert("ok".into(), json!(true));
                        Value::Object(fields)
                    }
                    Ok(_) => {
                        json!({ "t": "stats", "ok": false, "error": "unreadable stats", "machine": machine })
                    }
                    Err(e) => json!({ "t": "stats", "ok": false, "error": e, "machine": machine }),
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        "weeklyRecap" => {
            // The desktop's weekly recap, last week or month or this one so far,
            // on this Mac and every connected computer. Reading the agents'
            // history is slow, so it runs off the read loop and answers through
            // the out-queue.
            let last = v.get("week").and_then(Value::as_str) != Some("this");
            let period: crate::weekly_recap::RecapPeriod = v
                .get("period")
                .and_then(|p| serde_json::from_value(p.clone()).ok())
                .unwrap_or_default();
            let fresh = v.get("fresh").and_then(Value::as_bool).unwrap_or(false);
            let peers = app
                .try_state::<crate::peerclient::PeerClientHub>()
                .map(|s| s.inner().clone());
            let out = out.clone();
            std::thread::spawn(move || {
                let which = if last { "last" } else { "this" };
                let week = period.start(last, chrono::Local::now().date_naive());
                let read = crate::weekly_recap::kept_week(peers.as_ref(), &week, period, fresh);
                let reply = match read {
                    Ok(recap) => json!({
                        "t": "weeklyRecap", "ok": true, "week": which, "period": period,
                        "recap": recap,
                    }),
                    Err(e) => json!({
                        "t": "weeklyRecap", "ok": false, "week": which, "period": period,
                        "error": e,
                    }),
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        "limits" => {
            // Agent plan-usage meters (the desktop Usage page). A lock-and-clone
            // of the in-memory store, so it answers on the read loop rather than
            // the out-queue.
            let mut reply = limits_payload(app, None);
            reply["t"] = json!("limits");
            reply["ok"] = json!(true);
            send(ws, reply)?;
        }
        "ttsSpeak" => {
            // Synthesize an automation result for the phone's read-aloud. Slow
            // (a network round trip per chunk), so it runs off the read loop and
            // replies through the out-queue. `reqId` lets the phone drop the
            // answer to a request it has already moved on from.
            let req_id = str_field("reqId").unwrap_or_default();
            let text = str_field("text").unwrap_or_default();
            let out = out.clone();
            std::thread::spawn(move || {
                let choice = crate::speech::choice::phone(&crate::config::load_settings());
                let said = crate::speech::speak(&choice.ask(&text), crate::speech::Want::Small);
                let reply = match said {
                    Ok(clip) => json!({
                        "t": "ttsSpeak", "reqId": req_id, "ok": true, "format": clip.format,
                        "audio": base64::engine::general_purpose::STANDARD.encode(clip.bytes),
                    }),
                    Err(e) => json!({ "t": "ttsSpeak", "reqId": req_id, "ok": false, "error": e }),
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        "jobs" => match crate::jobs::list_all_jobs() {
            Ok(jobs) => send(
                ws,
                json!({ "t": "jobs", "ok": true, "jobs": phone_jobs::for_phone(jobs, &v),
                "machines": crate::jobs::machines::known_machines(),
                "defaultAgent": crate::jobs::default_ai_cli(),
                "missingAgents": phone_jobs::missing_agents() }),
            )?,
            Err(e) => send(ws, json!({ "t": "jobs", "ok": false, "error": e }))?,
        },
        "mailPreview" => mail_preview::handle(app, out, &v),
        "jobHistory" => {
            let project = str_field("project").unwrap_or_default();
            let job_id = str_field("jobId").unwrap_or_default();
            match crate::jobs::job_history(project.clone(), job_id.clone()) {
                Ok(entries) => send(
                    ws,
                    json!({ "t": "jobHistory", "project": project,
                    "jobId": job_id, "ok": true, "entries": entries }),
                )?,
                Err(e) => send(
                    ws,
                    json!({ "t": "jobHistory", "project": project,
                    "jobId": job_id, "ok": false, "error": e }),
                )?,
            }
        }
        "jobLiveOutput" => {
            let project = str_field("project").unwrap_or_default();
            let job_id = str_field("jobId").unwrap_or_default();
            match crate::jobs::job_live_output(project.clone(), job_id.clone()) {
                Ok(live) => send(
                    ws,
                    json!({ "t": "jobLiveOutput", "project": project,
                    "jobId": job_id, "ok": true, "live": live }),
                )?,
                Err(e) => send(
                    ws,
                    json!({ "t": "jobLiveOutput", "project": project,
                    "jobId": job_id, "ok": false, "error": e }),
                )?,
            }
        }
        "markJobSeen" => {
            let project = str_field("project").unwrap_or_default();
            let job_id = str_field("jobId").unwrap_or_default();
            // `at` marks the run the phone opened: everything up to it is read,
            // anything newer stays unread. Absent means "all of it".
            let at = v.get("at").and_then(Value::as_u64).filter(|n| *n > 0);
            let r = crate::jobs::mark_job_seen(app.clone(), project.clone(), job_id.clone(), at);
            let mut reply = result_reply("markJobSeen", r);
            reply["project"] = json!(project);
            reply["jobId"] = json!(job_id);
            send(ws, reply)?;
        }
        "markAllJobsSeen" => {
            let r = crate::jobs::mark_all_jobs_seen(app.clone());
            send(ws, result_reply("markAllJobsSeen", r))?;
        }
        "runJob" => {
            let project = str_field("project").unwrap_or_default();
            let job_id = str_field("jobId").unwrap_or_default();
            let r = crate::jobs::run_job_now(app.clone(), project.clone(), job_id.clone());
            let mut reply = result_reply("runJob", r);
            reply["project"] = json!(project);
            reply["jobId"] = json!(job_id);
            send(ws, reply)?;
        }
        "stopJob" => {
            let project = str_field("project").unwrap_or_default();
            let job_id = str_field("jobId").unwrap_or_default();
            let r = crate::jobs::stop_job_run(app.clone(), project.clone(), job_id.clone());
            let mut reply = result_reply("stopJob", r);
            reply["project"] = json!(project);
            reply["jobId"] = json!(job_id);
            send(ws, reply)?;
        }
        // Stopping the run takes a moment, and the Mac's window opens the tab.
        "takeOverJob" => {
            let project = str_field("project").unwrap_or_default();
            let job_id = str_field("jobId").unwrap_or_default();
            let out = out.clone();
            let app = app.clone();
            std::thread::spawn(move || {
                let r = crate::jobs::takeover::take_over_in_app(&app, &project, &job_id);
                let mut reply = result_reply("takeOverJob", r);
                reply["project"] = json!(project);
                reply["jobId"] = json!(job_id);
                let _ = out.try_send(reply.to_string());
            });
        }
        // Reading the conversation's file and opening the tab are the Mac's window's.
        "continueJobRun" => {
            let project = str_field("project").unwrap_or_default();
            let job_id = str_field("jobId").unwrap_or_default();
            let at = v.get("at").and_then(Value::as_u64).unwrap_or_default();
            let out = out.clone();
            let app = app.clone();
            std::thread::spawn(move || {
                let r = crate::jobs::continue_run::open_in_app(&app, &project, &job_id, at);
                let mut reply = result_reply("continueJobRun", r);
                reply["project"] = json!(project);
                reply["jobId"] = json!(job_id);
                let _ = out.try_send(reply.to_string());
            });
        }
        "pauseJobs" => send(ws, job_pause::pause(app, &v))?,
        "resumeJobs" => send(ws, job_pause::resume(app))?,
        "skipJobRun" => send(ws, job_skip::skip(app, &v))?,
        "setJobEnabled" => {
            let project = str_field("project").unwrap_or_default();
            let job_id = str_field("jobId").unwrap_or_default();
            let enabled = v.get("enabled").and_then(Value::as_bool).unwrap_or(false);
            let r =
                crate::jobs::set_job_enabled(app.clone(), project.clone(), job_id.clone(), enabled);
            let mut reply = result_reply("setJobEnabled", r);
            reply["project"] = json!(project);
            reply["jobId"] = json!(job_id);
            send(ws, reply)?;
        }
        "sendJobFollowup" => {
            let project = str_field("project").unwrap_or_default();
            let job_id = str_field("jobId").unwrap_or_default();
            let at = v.get("at").and_then(Value::as_u64).unwrap_or_default();
            let message = str_field("message").unwrap_or_default();
            let agent = str_field("agent").unwrap_or_default();
            let model = str_field("model").unwrap_or_default();
            let effort = str_field("effort").unwrap_or_default();
            let r = crate::jobs::send_job_followup(
                app.clone(),
                project.clone(),
                job_id.clone(),
                at,
                message,
                agent,
                model,
                effort,
            );
            let mut reply = result_reply("sendJobFollowup", r);
            reply["project"] = json!(project);
            reply["jobId"] = json!(job_id);
            send(ws, reply)?;
        }
        "answerJobQuestion" | "dismissJobQuestion" => {
            let project = str_field("project").unwrap_or_default();
            let job_id = str_field("jobId").unwrap_or_default();
            let ask_id = str_field("askId").unwrap_or_default();
            let r = if t == "answerJobQuestion" {
                let answers = v.get("answers").cloned().unwrap_or(Value::Null);
                crate::jobs::ask::answer_job_question(
                    app.clone(),
                    project.clone(),
                    job_id.clone(),
                    ask_id,
                    answers,
                )
            } else {
                crate::jobs::ask::dismiss_job_question(
                    app.clone(),
                    project.clone(),
                    job_id.clone(),
                    ask_id,
                )
            };
            let mut reply = result_reply(t, r);
            reply["project"] = json!(project);
            reply["jobId"] = json!(job_id);
            send(ws, reply)?;
        }
        // The raw YAML body of one job, so the phone editor can seed an edit from
        // the exact stored config (the desktop reads it from the layer file too).
        "jobConfig" => {
            let project = str_field("project").unwrap_or_default();
            let job_id = str_field("jobId").unwrap_or_default();
            let source = str_field("source").unwrap_or_else(|| "project".into());
            let mut reply = json!({ "t": "jobConfig", "project": project, "jobId": job_id });
            match crate::jobs::read_job_body(project.clone(), source, job_id.clone()) {
                Ok(job) => {
                    reply["ok"] = json!(true);
                    reply["job"] = job;
                }
                Err(e) => {
                    reply["ok"] = json!(false);
                    reply["error"] = json!(e);
                }
            }
            send(ws, reply)?;
        }
        // Create or edit a job from the phone. Carries the full job body; `id` is
        // present when editing, empty to create. The write reflows the layer file,
        // so it runs off the read loop and replies through the out-queue. On
        // success a `job-status` emit refreshes the desktop's Jobs views and (via
        // the hub's job-status listener) rebroadcasts `jobs-changed` to phones.
        "saveJob" => {
            let source = str_field("source").unwrap_or_else(|| "global".into());
            let project = str_field("project").unwrap_or_default();
            let id = str_field("id").unwrap_or_default();
            let job = v.get("job").cloned().unwrap_or(Value::Null);
            let out = out.clone();
            let app = app.clone();
            std::thread::spawn(move || {
                let r = crate::jobs::save_job_body(source, project.clone(), id.clone(), job);
                let reply = match &r {
                    Ok(()) => {
                        let _ = app.emit("job-status", json!({ "project": project }));
                        json!({ "t": "saveJob", "ok": true, "id": id })
                    }
                    Err(e) => json!({ "t": "saveJob", "ok": false, "id": id, "error": e }),
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        // Delete a job's config and forget its saved state; `deleteCopies` also
        // tears down the duplicates its runs left behind (a slow path), so this
        // runs off the read loop and replies through the out-queue.
        "deleteJob" => {
            let source = str_field("source").unwrap_or_else(|| "global".into());
            let project = str_field("project").unwrap_or_default();
            let id = str_field("id").unwrap_or_default();
            let delete_copies = v
                .get("deleteCopies")
                .and_then(Value::as_bool)
                .unwrap_or(false);
            let out = out.clone();
            let app = app.clone();
            std::thread::spawn(move || {
                let r = crate::jobs::delete_job_body(
                    app.clone(),
                    source,
                    project.clone(),
                    id.clone(),
                    crate::jobs::copies::Copies::asked(delete_copies),
                );
                let reply = match &r {
                    Ok(()) => {
                        let _ = app.emit("job-status", json!({ "project": project }));
                        json!({ "t": "deleteJob", "ok": true, "id": id })
                    }
                    Err(e) => json!({ "t": "deleteJob", "ok": false, "id": id, "error": e }),
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        "terminals" => {
            let project = str_field("project").unwrap_or_default();
            if tabs::wake(app, hub, &project) || tabs::awaiting_restore(hub, &project) {
                let (app, hub, out) = (app.clone(), hub.clone(), out.clone());
                std::thread::spawn(move || {
                    tabs::await_tree(&hub, &project);
                    let _ = out.try_send(tabs::terminals_frame(&app, &hub, &project).to_string());
                });
            } else {
                send(ws, tabs::terminals_frame(app, hub, &project))?;
            }
        }
        "slash" => {
            // Slash-command autocomplete for a terminal: the frontend registered
            // which AI CLI the terminal runs (detected from its launch command);
            // the user's lpm skills, then that CLI's built-ins and the project's
            // custom commands. Listing may be an SSH round trip, so it runs off
            // this connection's thread.
            let id = str_field("id").unwrap_or_default();
            let project = str_field("project").unwrap_or_default();
            let cli = hub
                .inner
                .clis
                .lock()
                .unwrap()
                .get(&id)
                .cloned()
                .unwrap_or_default();
            if cli.is_empty() {
                send(ws, json!({ "t": "slash", "id": id, "commands": [] }))?;
            } else {
                let out = out.clone();
                std::thread::spawn(move || {
                    let cwd = config::project_root(&project)
                        .map(|(r, _)| r)
                        .unwrap_or_default();
                    let agent = crate::aigen::list_agent_commands(cli, cwd).unwrap_or_default();
                    let commands = crate::remote_lpm_commands::slash_rows(&project, agent);
                    let _ = out.try_send(
                        json!({ "t": "slash", "id": id, "commands": commands }).to_string(),
                    );
                });
            }
        }
        "mentions" => {
            // @-mention autocomplete (remote/mentions.rs). It asks the other
            // computers for their projects, so it runs off this connection's thread.
            let project = str_field("project").unwrap_or_default();
            let (app, out) = (app.clone(), out.clone());
            std::thread::spawn(move || {
                let _ = out.try_send(mentions::frame(&app, &project).to_string());
            });
        }
        "history" => {
            // Recall: recent sent prompts for this project (scoped by project, not
            // terminal, because the desktop records under a stable historyKey the
            // phone doesn't have — the ephemeral pty id wouldn't match).
            // Paired computers' prompts are merged in, so this replies off the
            // read loop, in order with the phone's other history requests.
            let project = str_field("project").unwrap_or_default();
            let input = crate::message_history::QueryInput {
                scope: "project".into(),
                project_name: project.clone(),
                search: str_field("q").unwrap_or_default(),
                limit: 100,
                machines: true,
                ..Default::default()
            };
            let (app, out) = (app.clone(), out.clone());
            crate::message_history_machines::in_order(move || {
                let rows = crate::message_history_machines::query(&app, &input).unwrap_or_default();
                let rows = serde_json::to_value(rows).unwrap_or_else(|_| json!([]));
                let reply = json!({ "t": "history", "project": project, "rows": rows });
                let _ = out.try_send(reply.to_string());
            });
        }
        "historyAdd" => {
            // Record a prompt the phone sent so it joins the shared history (and
            // shows up on the desktop too).
            // `draft`, the one it was opened from, may be another computer's: off the
            // read loop, before the history the phone asks for next.
            let text = str_field("text").unwrap_or_default();
            if !text.trim().is_empty() {
                let input = history_input::of(&v, text, Default::default());
                let app = app.clone();
                crate::message_history_machines::in_order(move || {
                    let _ = crate::message_history::message_history_add(
                        app.clone(),
                        app.state::<crate::message_history::MessageHistoryState>(),
                        input,
                    );
                });
            }
        }
        "upload" => {
            // The phone sends a base64 blob; save it to a temp file on the Mac and
            // return its path (paste-quoted, scp'd first for a remote pane). The
            // phone drops the path into the composer, which pastes it so an agent
            // like Claude Code loads it. With `name` the original filename is
            // preserved for any mime (arbitrary file); without it, an image keyed by
            // `mime` — so existing image-only callers keep working. Now that
            // arbitrary (potentially large) files are accepted, the base64 decode +
            // fs write + possible scp runs on a worker thread and replies via the
            // out-queue, so it never stalls keystrokes/resizes on this connection.
            // The optional `reqId` is echoed verbatim so the phone correlates the
            // reply by id instead of FIFO (which desyncs on a dropped reply); absent
            // reqId → reply omits it (unchanged for older phones).
            let id = str_field("id").unwrap_or_default();
            let data = str_field("data").unwrap_or_default();
            let mime = str_field("mime").unwrap_or_else(|| "image/png".to_string());
            let name = str_field("name");
            let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
            let (app, out) = (app.clone(), out.clone());
            std::thread::spawn(move || {
                let res = crate::upload::upload_file_for_terminal(
                    app.state::<pty::PtyState>(),
                    id.clone(),
                    data,
                    mime,
                    name,
                );
                let mut reply = match res {
                    Ok(path) => {
                        let path = crate::upload::format_paste_paths(std::slice::from_ref(&path));
                        json!({ "t": "upload", "id": id, "ok": true, "path": path })
                    }
                    Err(e) => json!({ "t": "upload", "id": id, "ok": false, "error": e }),
                };
                if !req_id.is_null() {
                    reply["reqId"] = req_id;
                }
                let _ = out.try_send(reply.to_string());
            });
        }
        "status" => {
            let project = str_field("project").unwrap_or_default();
            let store = app.state::<Arc<StatusStore>>();
            let (list, seen) = (store.list(&project), store.seen_list(&project));
            send(
                ws,
                json!({
                    "t": "status",
                    "project": project,
                    "status": list,
                    "seen": seen,
                    "scheduledPanes": store.scheduled_panes(&project),
                }),
            )?;
        }
        // Dismiss a finished agent status the phone's terminal screen has shown —
        // the same as the desktop's tab click, so every entry on that pane holding
        // this value turns seen, or goes. The `status-changed` emit is what refreshes
        // the desktop and every other connected phone.
        "clearStatus" => {
            let project = str_field("project").unwrap_or_default();
            let pane_id = str_field("paneId").unwrap_or_default();
            let value = str_field("value").unwrap_or_default();
            if !pane_id.is_empty()
                && !value.is_empty()
                && crate::status::seen::retire_viewed(
                    &app.state::<Arc<StatusStore>>(),
                    &project,
                    &pane_id,
                    &value,
                )
            {
                let _ = app.emit("status-changed", &project);
            }
        }
        "archiveStatus" | "markStatusSeen" | "markStatusUnread" => {
            crate::remote_seen::handle(app, t, &v)
        }
        "finishPaused" => paused::handle(app, &v),
        // Register (or refresh) this device's push identity: its push token (APNs
        // from iOS's `apnsToken`, APNs or FCM from `pushToken`), the APNs
        // environment, and the phone's AES key the sealed payload is encrypted
        // under. Sent after every successful auth (the token can rotate). Persisted
        // on the device record so a later status transition can push while the phone
        // is backgrounded and its socket is gone.
        "apnsToken" | "pushToken" => match push_registration(t, &v) {
            // This ack is the phone's only sign that a registration didn't take
            // (it re-sends on reconnect, never within a session), so it has to
            // carry the real result rather than a fixed true.
            Ok(reg) => {
                let stored = set_push_token(hub, device_id, &reg);
                let mut ack = json!({ "t": t, "ok": stored });
                if let Some(count) = icon_count::registered(hub, device_id) {
                    count.write(&mut ack);
                }
                send(ws, ack)?;
            }
            Err(e) => send(ws, json!({ "t": t, "ok": false, "error": e }))?,
        },
        "sub" => {
            let Some(id) = str_field("id") else {
                return Ok(());
            };
            // No session: the terminal exited (its `exit` frame may have been
            // dropped) or lpm restarted since. Say so instead of seeding an empty
            // screen the phone would keep typing into.
            let Some((cols, rows)) = pty::remote_dims(&app.state::<pty::PtyState>(), &id) else {
                send(
                    ws,
                    json!({ "t": "exit", "id": id, "code": -1, "gone": true }),
                )?;
                return Ok(());
            };
            subs.lock().unwrap().insert(id.clone());
            // Opening a terminal screen on the phone takes control of it (the
            // surface the user just opened should be where it's live). The
            // previous owner is pushed a `control` frame and flips to its
            // placeholder. `owner` in the seed confirms this phone owns it. A
            // phone showing the terminal as a chat draws no screen, so it leaves
            // control where it is, and gives it up if it held it.
            let ctrl = app.state::<crate::control::ControlState>();
            let me = mobile_owner(hub, device_id);
            let chat = v.get("chat").and_then(Value::as_bool) == Some(true);
            let (owner, changed) = if chat {
                ctrl.unpresent(&id, &me)
            } else {
                let (owner, changed) = ctrl.claim(&id, me);
                (Some(owner), changed)
            };
            if changed {
                crate::control::broadcast(app, &id, &owner);
            }
            // A phone that already has this terminal on screen (it locked, went
            // offline, or missed frames) sends the offset it got to. Handing it
            // just that slice keeps its screen — and its scrollback — intact;
            // a replay onto a reset emulator can only approximate the screen a
            // running full-screen program believes it is drawing on, and the
            // program's next incremental update then lands on stale cells.
            let from = v.get("from").and_then(Value::as_u64);
            // With the clients locked, so output held for an away phone counts on
            // from where this seed ends.
            let (data, off, reset) = {
                let _clients = hub.inner.clients.lock().unwrap();
                away.forget(&id);
                match from.and_then(|f| hub.ring_since(&id, f)) {
                    Some((data, off)) => (data, off, false),
                    None => {
                        let (data, off) = hub.ring_seed(&id);
                        (data, off, true)
                    }
                }
            };
            let mut seed = json!({ "t": "seed", "id": id, "cols": cols, "rows": rows, "data": data, "off": off, "reset": reset, "owner": crate::control::owner_json(&owner) });
            if let Some(draft) = drafts::held(hub, &id) {
                seed["draft"] = draft;
            }
            send(ws, seed)?;
            if chat {
                chat_size::fit(app, &id);
            }
            tell_when::opened(app, out, &id);
        }
        // `release`: the phone switched the terminal to its chat, keeping the stream.
        "unsub" | "release" => {
            if let Some(id) = str_field("id") {
                if t == "unsub" {
                    subs.lock().unwrap().remove(&id);
                    away.forget(&id);
                }
                let (owner, changed) = app
                    .state::<crate::control::ControlState>()
                    .unpresent(&id, &mobile_owner(hub, device_id));
                if changed {
                    crate::control::broadcast(app, &id, &owner);
                }
                if t == "release" {
                    chat_size::fit(app, &id);
                }
            }
        }
        "claim" => {
            if let Some(id) = str_field("id") {
                let (owner, changed) = app
                    .state::<crate::control::ControlState>()
                    .claim(&id, mobile_owner(hub, device_id));
                if changed {
                    crate::control::broadcast(app, &id, &Some(owner));
                }
            }
        }
        "in" => {
            if let (Some(id), Some(d)) = (str_field("id"), str_field("d")) {
                let typed = match v.get("again").and_then(Value::as_bool) {
                    Some(again) => message_enter::press(app, &id, &d, again),
                    None => pty::remote_write(app, &id, &d),
                };
                if typed.is_ok() {
                    crate::prompt_origin::phone_typed(&id, &d, || hub.agent_session(&id));
                }
            }
        }
        "resize" => {
            let id = str_field("id").unwrap_or_default();
            let cols = v.get("cols").and_then(Value::as_u64).unwrap_or(0) as u16;
            let rows = v.get("rows").and_then(Value::as_u64).unwrap_or(0) as u16;
            // Only the current owner may drive the single shared PTY geometry —
            // a non-owning phone must not fight the desktop over it. Absent an
            // owner (nobody claimed yet) the resize is allowed.
            let ctrl = app.state::<crate::control::ControlState>();
            let may_resize = match ctrl.owner_of(&id) {
                None => true,
                Some(o) => o.kind == "mobile" && o.id == device_id,
            };
            if !id.is_empty() && cols > 0 && rows > 0 && may_resize {
                let _ = pty::remote_resize(app, &id, cols, rows);
            }
        }
        "start" => {
            let name = str_field("name").unwrap_or_default();
            let profile = str_field("profile").unwrap_or_default();
            let r = crate::portpolicy::start_project(app, &name, &profile);
            send(ws, start_reply("start", &name, None, r))?;
        }
        "stop" => {
            let name = str_field("name").unwrap_or_default();
            let r =
                services::stop_project_internal(app, &app.state::<services::ServiceState>(), &name);
            send(ws, result_reply("stop", r))?;
        }
        "toggleService" => {
            let name = str_field("name").unwrap_or_default();
            let service = str_field("service").unwrap_or_default();
            // Off the read loop: a start may free a port first and wait for it.
            let (app, out) = (app.clone(), out.clone());
            std::thread::spawn(move || {
                let r = crate::portpolicy::toggle_service(&app, &name, &service);
                let reply = start_reply("toggleService", &name, Some(&service), r);
                let _ = out.try_send(reply.to_string());
            });
        }
        // Restart one service (stopping its process first) or stop it outright —
        // what a toggle can't say for a service whose process already ended.
        // Off the read loop: a restart waits for the old shell to go.
        "restartService" | "stopService" => {
            let name = str_field("name").unwrap_or_default();
            let service = str_field("service").unwrap_or_default();
            let (app, out, verb) = (app.clone(), out.clone(), t.to_string());
            std::thread::spawn(move || {
                let state = app.state::<services::ServiceState>();
                let (n, s) = (name.clone(), service.clone());
                let r = if verb == "restartService" {
                    services::restart_project_service(app.clone(), state, n, s)
                } else {
                    services::stop_project_service(app.clone(), state, n, s)
                };
                let _ = out.try_send(start_reply(&verb, &name, Some(&service), r).to_string());
            });
        }
        // Leave a crashed service down instead of starting it again.
        "stopRestarting" => {
            let name = str_field("name").unwrap_or_default();
            let service = str_field("service").unwrap_or_default();
            crate::autorestart::stop_restarting_service(app.clone(), name, service);
            send(ws, json!({ "t": "stopRestarting", "ok": true }))?;
        }
        "duplicate" => duplicate::handle(app, out, &v),
        // The desktop duplicate modal seeds its toggles from persisted settings;
        // the phone fetches the same values so its modal opens with matching
        // defaults. Fallbacks mirror BulkDuplicateDialog (pullLatest defaults on).
        "duplicateDefaults" => {
            let s = config::load_settings();
            let b = |k: &str, d: bool| s.get(k).and_then(Value::as_bool).unwrap_or(d);
            send(
                ws,
                json!({
                    "t": "duplicateDefaults",
                    "excludeUncommitted": b("duplicateExcludeUncommitted", false),
                    "reinstallDeps": b("duplicateReinstallDeps", false),
                    "pullLatest": b("duplicatePullLatest", true),
                }),
            )?;
        }
        // Remove a project (the phone only offers this for duplicates, whose
        // folders are deleted from disk). Also a direct config/disk op;
        // remove_project refuses to delete an original that still has duplicates.
        "remove" => {
            remove_copy::handle(app, out, device_id, &v);
        }
        // Rename a project's display label, reusing the desktop's set_project_label
        // (writes the project's own YAML, emits `projects-changed` so the desktop
        // webview and paired phones both refresh). A local config op — works with no
        // main window open.
        "renameProject" => {
            let project = str_field("project").unwrap_or_default();
            let name = str_field("name").unwrap_or_default();
            let r = crate::commands_real::set_project_label(app.clone(), project.clone(), name);
            send(ws, git_result_reply("renameProject", &project, r))?;
        }
        // A project's About (a few lines and the links to its ticket or
        // thread), written to its own YAML exactly as the desktop's editor does.
        // Blank clears it.
        "setProjectAbout" => {
            let project = str_field("project").unwrap_or_default();
            let about = str_field("about").unwrap_or_default();
            let r = crate::project_about::set_project_about(app.clone(), project.clone(), about);
            send(ws, git_result_reply("setProjectAbout", &project, r))?;
        }
        // Set or clear a project's person-set work status, reusing the desktop's
        // set_work_status (writes the project's own YAML, emits `projects-changed`
        // so the desktop webview and paired phones both refresh). A null or absent
        // `status` clears the block. Another local config op — no main window needed.
        "setWorkStatus" => {
            let project = str_field("project").unwrap_or_default();
            let r = serde_json::from_value::<Option<crate::commands_real::WorkStatusPatch>>(
                v.get("status").cloned().unwrap_or(Value::Null),
            )
            .map_err(|e| e.to_string())
            .and_then(|status| {
                crate::commands_real::set_work_status(app.clone(), project.clone(), status)
            });
            send(ws, git_result_reply("setWorkStatus", &project, r))?;
        }
        // A project's own auto pull choice: true, false, or null to follow its
        // parent and then Settings. Writes the project's YAML like the desktop's
        // Git › Auto pull menu and emits `projects-changed`.
        "setAutoPull" => {
            let project = str_field("project").unwrap_or_default();
            let value = v.get("value").and_then(Value::as_bool);
            let r = crate::gitautopull::set_auto_pull(app.clone(), project.clone(), value);
            send(ws, git_result_reply("setAutoPull", &project, r))?;
        }
        // Every copy of a project on its own ports (`step` apart), or null to put
        // them back on the original's, as the desktop's Duplicate dialog does.
        "setCopyPorts" => {
            let project = str_field("project").unwrap_or_default();
            let step = v.get("step").and_then(Value::as_i64);
            let r = crate::copyports_app::set_copy_ports(app.clone(), project.clone(), step);
            send(ws, git_result_reply("setCopyPorts", &project, r))?;
        }
        // The scripts every copy of a project runs, as the desktop's Duplicate
        // dialog shows them under Advanced.
        "copyScripts" | "setCopyScripts" | "allowCopyScripts" => {
            send(ws, copy_scripts::reply(app, t, &v))?;
        }
        // Run an action / open a new terminal. A terminal is a frontend pane-tree +
        // command-injection concept, not a raw pty op — spawning one from Rust would
        // orphan it (no tab, label, or command typed in). So relay to the owner
        // window, which runs its normal create-terminal flow; the new terminal then
        // reaches the phone via the label push + output tee (re-request `terminals`).
        "runAction" => {
            let project = str_field("project").unwrap_or_default();
            let action = str_field("action").unwrap_or_default();
            // The phone owns the confirm + inputs gauntlet now, so it relays the
            // collected input values and `confirmed:true` to tell the owner window
            // to run the action directly rather than re-prompting on the Mac.
            let confirmed = v.get("confirmed").and_then(Value::as_bool).unwrap_or(false);
            let input_values = v.get("inputValues").cloned().unwrap_or_else(|| json!({}));
            if app.get_window("main").is_none() {
                send(
                    ws,
                    json!({ "t": "runAction", "ok": false, "project": project,
                    "error": format!("Open the lpm app on your {MACHINE} to run actions.") }),
                )?;
            } else {
                if !project.is_empty() && !action.is_empty() {
                    let mut req = json!({ "project": project, "action": action,
                        "inputValues": input_values, "confirmed": confirmed });
                    if let Some(prompt) = str_field("prompt").filter(|p| !p.trim().is_empty()) {
                        req["prompt"] = json!(prompt);
                    }
                    if let Some(account) = crate::remote_agents::action_account(&v) {
                        req["account"] = account;
                    }
                    queue_run_action(hub, app, req);
                }
                send(ws, json!({ "t": "runAction", "ok": true }))?;
            }
        }
        // Run a non-terminal action headlessly, driven entirely from Rust so it works
        // even with the Mac's main window closed. The run streams into the background
        // registry; the phone polls `actionBgOutput` for its output + status. The
        // caller-supplied `runId` keys the run for polling and cancellation.
        "runActionBackground" => {
            let project = str_field("project").unwrap_or_default();
            let action = str_field("action").unwrap_or_default();
            let run_id = str_field("runId").unwrap_or_default();
            let input_values: HashMap<String, String> = v
                .get("inputValues")
                .and_then(Value::as_object)
                .map(|m| {
                    m.iter()
                        .filter_map(|(k, val)| val.as_str().map(|s| (k.clone(), s.to_string())))
                        .collect()
                })
                .unwrap_or_default();
            if project.is_empty() || action.is_empty() || run_id.is_empty() {
                send(
                    ws,
                    json!({ "t": "runActionBackground", "ok": false, "runId": run_id,
                    "error": "Missing project, action, or runId." }),
                )?;
            } else {
                let app2 = app.clone();
                std::thread::spawn(move || {
                    let _ = crate::actions::run_action_background(
                        app2,
                        project,
                        action,
                        input_values,
                        run_id,
                    );
                });
                send(ws, json!({ "t": "runActionBackground", "ok": true }))?;
            }
        }
        // Poll one background run's accumulated output + terminal status. `found` is
        // false once the run has been reaped (or never existed).
        "actionBgOutput" => {
            let run_id = str_field("runId").unwrap_or_default();
            let reply = match crate::actions::background_run_output(&run_id) {
                Some(s) => json!({ "t": "actionBgOutput", "ok": true, "found": true,
                    "runId": s.run_id, "project": s.project, "label": s.label,
                    "startedAt": s.started_at, "text": s.text, "running": s.running,
                    "success": s.success, "error": s.error, "tests": s.tests, "cwd": s.cwd }),
                None => {
                    json!({ "t": "actionBgOutput", "ok": true, "found": false, "runId": run_id })
                }
            };
            send(ws, reply)?;
        }
        // Cancel a running background action (reaps its process tree). A no-op if the
        // run already finished or is unknown.
        "cancelActionBackground" => {
            let run_id = str_field("runId").unwrap_or_default();
            tell_when::stops_action(hub, device_id, &run_id);
            let _ = crate::actions::cancel_action_background(run_id.clone());
            send(
                ws,
                json!({ "t": "cancelActionBackground", "ok": true, "runId": run_id }),
            )?;
        }
        // List a project's background runs (running + recently finished) so a
        // reconnecting phone can re-attach to a run it started before relaunch.
        "backgroundRuns" => {
            let project = str_field("project").unwrap_or_default();
            let runs: Vec<Value> = crate::actions::list_background_runs(&project)
                .into_iter()
                .map(|s| {
                    json!({ "runId": s.run_id, "label": s.label, "startedAt": s.started_at,
                        "running": s.running, "success": s.success, "error": s.error })
                })
                .collect();
            send(
                ws,
                json!({ "t": "backgroundRuns", "ok": true, "project": project, "runs": runs }),
            )?;
        }
        "newTerminal" => {
            let project = str_field("project").unwrap_or_default();
            if app.get_window("main").is_none() {
                send(
                    ws,
                    json!({ "t": "newTerminal", "ok": false, "project": project,
                    "error": format!("Open the lpm app on your {MACHINE} to open a new terminal.") }),
                )?;
            } else {
                if !project.is_empty() {
                    let req = crate::remote_agents::new_terminal_request(&project, &v);
                    queue_run_action(hub, app, req);
                }
                send(ws, json!({ "t": "newTerminal", "ok": true }))?;
            }
        }
        "agentOptions" => {
            crate::agent_launch_modes::reply(out, crate::remote_agents::reported_agents())
        }
        "agentSessions" => {
            let project = str_field("project").unwrap_or_default();
            crate::remote_agents::sessions(out, &v, open_agent_sessions(hub, &project));
        }
        "chatSearch" => {
            let project = str_field("project").unwrap_or_default();
            crate::remote_chat_search::chat_search(out, &v, open_agent_sessions(hub, &project));
        }
        // Continuing a past conversation opens a tab, which only the main
        // window's tab tree can do, so it takes the newTerminal relay.
        "resumeSession" => {
            let project = str_field("project").unwrap_or_default();
            let resume = crate::remote_agents::resume_request(&v);
            if app.get_window("main").is_none() {
                send(
                    ws,
                    json!({ "t": "resumeSession", "ok": false, "project": project,
                    "error": format!("Open the lpm app on your {MACHINE} to resume a session.") }),
                )?;
            } else {
                if let Some(resume) = resume.filter(|_| !project.is_empty()) {
                    queue_run_action(hub, app, json!({ "project": project, "resume": resume }));
                }
                send(ws, json!({ "t": "resumeSession", "ok": true }))?;
            }
        }
        "listDir" => crate::remote_files::handle(out, &v),
        "locatePath" => crate::remote_files::handle_locate(out, &v),
        // Terminal tab ops (close / rename / pin / restart, and the tab menu's fork /
        // title / close others / keep open) are also frontend pane-tree edits, so they take the
        // same owner-window relay: emit an event the mounted ProjectDetail resolves
        // back to its tab id and runs the normal handler. A restart runs an ended terminal again in its own tab,
        // under a new id the next `terminals` push carries.
        "closeTerminal"
        | "renameTerminal"
        | "pinTerminal"
        | "restartTerminal"
        | "forkTerminal"
        | "forkTerminalCopy"
        | "titleTerminal"
        | "closeOtherTerminals"
        | "keepTerminal"
        | "moveTerminal"
        | "continueInAgent"
        | "switchTerminalAccount" => {
            let project = str_field("project").unwrap_or_default();
            let id = str_field("id").unwrap_or_default();
            let op = match t {
                "closeTerminal" => "close",
                "renameTerminal" => "rename",
                "restartTerminal" => tab_menu::restart(&v),
                "pinTerminal" => "pin",
                "switchTerminalAccount" => "account",
                _ => tab_menu::op(t).unwrap_or_default(),
            };
            let op = tab_menu::when_done(op, &v);
            tell_when::closes_tabs(device_id, t, &v);
            if !project.is_empty() && !id.is_empty() {
                let _ = app.emit(
                    "remote-terminal-op",
                    json!({
                        "project": project,
                        "op": op,
                        "id": id,
                        "label": str_field(tab_menu::label_field(t)).unwrap_or_default(),
                        "account": str_field("account"),
                        "at": str_field("at"),
                    }),
                );
            }
            send(ws, json!({ "t": t, "ok": true }))?;
        }
        "revealTerminal" => send(ws, open_tab::reveal(app, &v))?,
        // A Claude tab's limit bar put away on the phone, as its × does on the Mac.
        "dismissLimitStop" => {
            if let Some(id) = str_field("id") {
                crate::claude_limit_stops::take(&id);
            }
            send(ws, json!({ "t": t, "ok": true }))?;
        }
        // Reorder a project's terminal tabs — same owner-window relay, but carries
        // the full new id order instead of a single id.
        "reorderTerminals" => {
            let project = str_field("project").unwrap_or_default();
            let order: Vec<String> = v
                .get("order")
                .and_then(Value::as_array)
                .map(|a| {
                    a.iter()
                        .filter_map(|x| x.as_str().map(str::to_string))
                        .collect()
                })
                .unwrap_or_default();
            if !project.is_empty() && !order.is_empty() {
                let _ = app.emit(
                    "remote-terminal-op",
                    json!({ "project": project, "op": "reorder", "id": "", "label": "", "order": order }),
                );
            }
            send(ws, json!({ "t": t, "ok": true }))?;
        }
        // The phone typed into a terminal's composer. Store it, fan it out to the
        // other clients (tagged with this device's id so the sender drops its own
        // echo), and emit for the desktop composer via `remote-composer-draft`.
        "composerDraft" => {
            if let Some(id) = str_field("id") {
                let text = str_field("text").unwrap_or_default();
                if let Some(draft) = drafts::mirror(hub, &id, &text, None, device_id) {
                    let _ = app.emit(
                        "remote-composer-draft",
                        json!({ "id": id, "text": text, "rev": draft["rev"] }),
                    );
                }
            }
        }
        // Git review & ship. Fast, local ops (status, per-file diff, commit, branch
        // list, checkout, discard-all) reply inline like the handlers above. The
        // slow ops — pull/push/fetch and PR creation (network) and the AI
        // message/title/body generators — must NOT block this client's loop or its
        // live terminal I/O stalls, so each runs on a worker thread and delivers its
        // typed reply through the client's outbound queue (`out`), consistent with
        // the overflow-drop policy. Pull/push/fetch flags mirror the desktop's git
        // options (gitOptions.ts) via the persisted settings helpers. project_root
        // is resolved inline first: a bad project is a cheap synchronous failure, so
        // it replies `ok:false` here rather than spawning.
        "git" => {
            let project = str_field("project").unwrap_or_default();
            match config::project_root(&project) {
                // A big-repo status scan can take a while, so run it on a worker
                // and reply through the out-queue rather than stalling this
                // client's live terminal I/O (project_root already resolved).
                Ok((cwd, _)) => {
                    let out = out.clone();
                    std::thread::spawn(move || {
                        // One porcelain scan yields both the branch header and the
                        // expanded changed-file list (replacing the former
                        // git_status + git_changed_files double scan).
                        // What only a copy has is told with the rest.
                        let (st, changed, ignored) = match config::peek_parent(&project) {
                            Some(_) => {
                                let (st, changed, ignored) =
                                    crate::git::git_status_files_and_ignored(&cwd);
                                (st, changed, Some(ignored))
                            }
                            None => {
                                let (st, changed) = crate::git::git_status_and_files(&cwd);
                                (st, changed, None)
                            }
                        };
                        let reply = if !st.is_git_repo {
                            let mut reply = json!({ "t": "git", "project": project, "ok": true, "isRepo": false,
                            "branch": "", "detached": false, "hasUpstream": false, "ahead": 0, "behind": 0,
                            "defaultBranch": "", "ghCli": false, "files": [] });
                            if st.unreadable {
                                reply["unreadable"] = json!(true);
                            }
                            reply
                        } else {
                            // Enrich each ChangedFile with a `stamp` (a working-tree
                            // fingerprint) so the phone can skip refetching diffs of
                            // files that didn't change between `git-changed` snapshots.
                            let head = crate::git::git_out(&cwd, &["rev-parse", "--short", "HEAD"])
                                .unwrap_or_default();
                            let files: Vec<Value> = changed
                                .iter()
                                .map(|f| {
                                    let mut o =
                                        serde_json::to_value(f).unwrap_or_else(|_| json!({}));
                                    if let Some(m) = o.as_object_mut() {
                                        let stamp = file_stamp(&cwd, &f.path);
                                        m.insert("stamp".into(), json!(format!("{stamp}-{head}")));
                                    }
                                    o
                                })
                                .collect();
                            let default_branch = crate::git::git_default_branch(cwd.clone());
                            let (lines_added, lines_removed) =
                                crate::gitlines::line_totals(&cwd, &changed);
                            let gh = crate::git::check_ghcli();
                            let mut reply = json!({ "t": "git", "project": project, "ok": true, "isRepo": true,
                            "branch": st.branch, "detached": st.detached, "hasUpstream": st.has_upstream,
                            "ahead": st.ahead, "behind": st.behind,
                            "defaultBranch": default_branch,
                            "ghCli": gh, "canReviewPrs": gh && crate::githost::on_github(&cwd),
                            "files": files,
                            "linesAdded": lines_added, "linesRemoved": lines_removed });
                            // The issue the branch was started from, which its pull
                            // request closes.
                            if let Some(issue) = crate::issue_branch::of_branch(&cwd, &st.branch) {
                                reply["issue"] = json!(issue);
                            }
                            // Commits not on the default branch: what a pull request of a pushed
                            // branch would hold, and what is only here while a branch has nowhere
                            // to push yet (a fresh worktree's).
                            if !default_branch.is_empty() && default_branch != st.branch {
                                let key = if st.has_upstream {
                                    "ownCommits"
                                } else {
                                    "aheadOfDefault"
                                };
                                reply[key] = json!(crate::git::git_commit_count(
                                    cwd.clone(),
                                    default_branch.clone(),
                                    "HEAD".into(),
                                ));
                            }
                            // What goes with a copy.
                            if let Some(only) = ignored.and_then(|ignored| {
                                crate::copy_only_here::with_ignored(&project, Some(ignored))
                            }) {
                                reply["onlyHere"] = json!(only);
                            }
                            if let Some(pulled) = crate::gitautopull::last_auto_pull(&cwd) {
                                reply["autoPulled"] = json!(pulled);
                            }
                            let conflicted = changed.iter().any(|f| f.status == "conflicted");
                            if let Some(merge) = conflicts::merge_state(&cwd, conflicted) {
                                reply["merge"] = merge;
                            }
                            reply
                        };
                        let _ = out.try_send(reply.to_string());
                    });
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "git", "project": project, "ok": false, "error": e }),
                )?,
            }
        }
        "gitDiff" => {
            let project = str_field("project").unwrap_or_default();
            let path = str_field("path").unwrap_or_default();
            match config::project_root(&project) {
                Ok((cwd, _)) => match crate::git::git_diff(cwd, vec![path.clone()]) {
                    Ok(diff) => {
                        let mut reply = diff_entry(&crate::git::BatchDiff {
                            path: path.clone(),
                            diff,
                            error: None,
                        });
                        reply["t"] = "gitDiff".into();
                        reply["project"] = project.into();
                        reply["ok"] = true.into();
                        send(ws, reply)?;
                    }
                    Err(e) => send(
                        ws,
                        json!({ "t": "gitDiff", "project": project, "path": path, "ok": false, "error": e }),
                    )?,
                },
                Err(e) => send(
                    ws,
                    json!({ "t": "gitDiff", "project": project, "path": path, "ok": false, "error": e }),
                )?,
            }
        }
        // Batch diff: fetch many files' diffs in one round trip (the phone
        // coalesces its lazy per-file requests). Slow on a big repo, so run on a
        // worker and reply through the out-queue. Each file gets the same binary
        // detection + size cap as the single `gitDiff` above; a per-file failure
        // surfaces as an `error` on that entry without sinking the batch.
        "gitDiffs" => {
            let project = str_field("project").unwrap_or_default();
            let paths: Vec<String> = v
                .get("paths")
                .and_then(Value::as_array)
                .map(|a| {
                    a.iter()
                        .filter_map(|x| x.as_str().map(str::to_string))
                        .collect()
                })
                .unwrap_or_default();
            match config::project_root(&project) {
                Ok((cwd, _)) => {
                    let out = out.clone();
                    std::thread::spawn(move || {
                        let files: Vec<Value> = crate::git::git_diffs(&cwd, &paths)
                            .iter()
                            .map(diff_entry)
                            .collect();
                        let _ = out.try_send(
                            json!({ "t": "gitDiffs", "project": project, "ok": true, "files": files })
                                .to_string(),
                        );
                    });
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "gitDiffs", "project": project, "ok": false, "error": e }),
                )?,
            }
        }
        "gitCommit" => {
            let project = str_field("project").unwrap_or_default();
            let message = str_field("message").unwrap_or_default();
            let files: Vec<String> = v
                .get("files")
                .and_then(Value::as_array)
                .map(|a| {
                    a.iter()
                        .filter_map(|x| x.as_str().map(str::to_string))
                        .collect()
                })
                .unwrap_or_default();
            let skip_hooks = v.get("skipHooks").and_then(Value::as_bool).unwrap_or(false);
            let root = commit_parts::picked(&v)
                .and_then(|parts| config::project_root(&project).map(|(cwd, _)| (cwd, parts)));
            match root {
                Ok((cwd, parts)) => {
                    let r = crate::git::commit_picked(&cwd, &message, &files, &parts, skip_hooks);
                    send(ws, commit_reply(&project, &cwd, r))?;
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "gitCommit", "project": project, "ok": false, "error": e }),
                )?,
            }
        }
        "gitPush" => {
            let project = str_field("project").unwrap_or_default();
            match config::project_root(&project) {
                Ok((cwd, _)) => {
                    let flags = git_push_flags();
                    let out = out.clone();
                    std::thread::spawn(move || {
                        let r = crate::git::git_push(cwd, flags);
                        let _ = out.try_send(git_result_reply("gitPush", &project, r).to_string());
                    });
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "gitPush", "project": project, "ok": false, "error": e }),
                )?,
            }
        }
        "gitPull" => {
            let project = str_field("project").unwrap_or_default();
            match config::project_root(&project) {
                Ok((cwd, _)) => {
                    let (strategy, flags) = git_pull_opts();
                    let out = out.clone();
                    std::thread::spawn(move || {
                        let r = crate::git::pull_branch(cwd, strategy, flags);
                        let _ = out.try_send(git_result_reply("gitPull", &project, r).to_string());
                    });
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "gitPull", "project": project, "ok": false, "error": e }),
                )?,
            }
        }
        "gitAutoPullUndo" => {
            let project = str_field("project").unwrap_or_default();
            match config::project_root(&project) {
                Ok((cwd, _)) => {
                    let out = out.clone();
                    std::thread::spawn(move || {
                        let r = crate::gitautopull::git_auto_pull_undo(cwd).map(|_| ());
                        let _ = out
                            .try_send(git_result_reply("gitAutoPullUndo", &project, r).to_string());
                    });
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "gitAutoPullUndo", "project": project, "ok": false, "error": e }),
                )?,
            }
        }
        "gitFetch" => {
            let project = str_field("project").unwrap_or_default();
            match config::project_root(&project) {
                Ok((cwd, _)) => {
                    let flags = git_fetch_flags();
                    let out = out.clone();
                    std::thread::spawn(move || {
                        let r = crate::git::git_fetch_all(cwd, flags);
                        let _ = out.try_send(git_result_reply("gitFetch", &project, r).to_string());
                    });
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "gitFetch", "project": project, "ok": false, "error": e }),
                )?,
            }
        }
        "gitBranches" => {
            let project = str_field("project").unwrap_or_default();
            match config::project_root(&project) {
                Ok((cwd, _)) => match crate::git::list_branches(cwd.clone()) {
                    Ok(branches) => {
                        // `Branch` serializes camelCase and omits `remote` when empty
                        // (serde skip_serializing_if), so a local branch carries no
                        // `remote` field at all.
                        let branches = crate::worktree_start::listed(&cwd, &branches);
                        let current = crate::git::git_status(cwd).branch;
                        send(
                            ws,
                            json!({ "t": "gitBranches", "project": project, "ok": true,
                            "current": current, "branches": branches }),
                        )?;
                    }
                    Err(e) => send(
                        ws,
                        json!({ "t": "gitBranches", "project": project, "ok": false, "error": e }),
                    )?,
                },
                Err(e) => send(
                    ws,
                    json!({ "t": "gitBranches", "project": project, "ok": false, "error": e }),
                )?,
            }
        }
        "gitCheckout" => {
            let project = str_field("project").unwrap_or_default();
            let branch = str_field("branch").unwrap_or_default();
            let remote = str_field("remote").unwrap_or_default();
            match config::project_root(&project) {
                Ok((cwd, _)) => {
                    let r = crate::git::checkout_branch(cwd, branch, remote);
                    send(ws, git_result_reply("gitCheckout", &project, r))?;
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "gitCheckout", "project": project, "ok": false, "error": e }),
                )?,
            }
        }
        // Create a new branch off HEAD, or off `from` when given, and check it
        // out (reuses the desktop's create_branch, which does `branch` +
        // checkout, falling back to `switch -c`). Inline like gitCheckout; on
        // success the phone refreshes its branch list + snapshot, so the new
        // current branch shows.
        "gitCreateBranch" => {
            let project = str_field("project").unwrap_or_default();
            let name = str_field("name").unwrap_or_default();
            let from = str_field("from");
            match config::project_root(&project) {
                Ok((cwd, _)) => {
                    let r = crate::git::create_branch(cwd, name, from, v.get("issue").and_then(Value::as_u64));
                    send(ws, git_result_reply("gitCreateBranch", &project, r))?;
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "gitCreateBranch", "project": project, "ok": false, "error": e }),
                )?,
            }
        }
        "gitBranchPulls" => branches::pulls(out, str_field("project").unwrap_or_default()),
        "gitDiscardAll" => {
            let project = str_field("project").unwrap_or_default();
            match config::project_root(&project) {
                Ok((cwd, _)) => {
                    let reply = match crate::git::git_discard_all(cwd) {
                        Ok(undo) => {
                            json!({ "t": "gitDiscardAll", "project": project, "ok": true, "undo": undo })
                        }
                        Err(e) => {
                            json!({ "t": "gitDiscardAll", "project": project, "ok": false, "error": e })
                        }
                    };
                    send(ws, reply)?;
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "gitDiscardAll", "project": project, "ok": false, "error": e }),
                )?,
            }
        }
        // One file's Discard from the phone's review, kept for Undo like Discard all.
        "gitDiscardFiles" => {
            let project = str_field("project").unwrap_or_default();
            let paths: Vec<String> = v
                .get("paths")
                .and_then(Value::as_array)
                .map(|a| {
                    a.iter()
                        .filter_map(Value::as_str)
                        .map(String::from)
                        .collect()
                })
                .unwrap_or_default();
            let reply = match config::project_root(&project) {
                Ok(_) if paths.is_empty() => Err("Pick a file to discard.".to_string()),
                Ok((cwd, _)) => crate::git::git_discard_files(cwd, paths.clone()),
                Err(e) => Err(e),
            };
            let mut out = json!({ "t": "gitDiscardFiles", "project": project, "paths": paths, "ok": reply.is_ok() });
            match reply {
                Ok(undo) => out["undo"] = json!(undo),
                Err(e) => out["error"] = json!(e),
            }
            send(ws, out)?;
        }
        // Undo for a phone's Discard all: puts back the copy its reply named.
        "gitRestoreDiscarded" => {
            let project = str_field("project").unwrap_or_default();
            let id = str_field("id").unwrap_or_default();
            match config::project_root(&project) {
                Ok((cwd, _)) => {
                    let r = crate::gitdiscards::git_restore_discarded(cwd, id);
                    send(ws, git_result_reply("gitRestoreDiscarded", &project, r))?;
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "gitRestoreDiscarded", "project": project, "ok": false, "error": e }),
                )?,
            }
        }
        // Live review: watch a project's working tree for this connection and push a
        // debounced `git-changed` when files change, so the phone's review screen
        // self-refreshes while an agent edits. Watchers are per-connection (held in
        // `watches`) and torn down on gitUnwatch, connection close, and revocation
        // (the map drops with the connection). Watching an already-watched project
        // is a no-op.
        "gitWatch" => {
            let project = str_field("project").unwrap_or_default();
            if watches.contains_key(&project) {
                send(
                    ws,
                    json!({ "t": "gitWatch", "project": project, "ok": true }),
                )?;
            } else {
                match config::project_root(&project) {
                    Ok((cwd, _)) => match start_git_watch(&cwd, &project, out, away.clone()) {
                        Ok(w) => {
                            watches.insert(project.clone(), w);
                            send(
                                ws,
                                json!({ "t": "gitWatch", "project": project, "ok": true }),
                            )?;
                        }
                        Err(e) => send(
                            ws,
                            json!({ "t": "gitWatch", "project": project, "ok": false, "error": e }),
                        )?,
                    },
                    Err(e) => send(
                        ws,
                        json!({ "t": "gitWatch", "project": project, "ok": false, "error": e }),
                    )?,
                }
            }
        }
        "gitUnwatch" => {
            let project = str_field("project").unwrap_or_default();
            if let Some(w) = watches.remove(&project) {
                w.stop.store(true, Ordering::SeqCst);
            }
            send(
                ws,
                json!({ "t": "gitUnwatch", "project": project, "ok": true }),
            )?;
        }
        "gitGenMessage" => {
            let project = str_field("project").unwrap_or_default();
            let files: Vec<String> = v
                .get("files")
                .and_then(Value::as_array)
                .map(|a| {
                    a.iter()
                        .filter_map(|x| x.as_str().map(str::to_string))
                        .collect()
                })
                .unwrap_or_default();
            let root = commit_parts::picked(&v)
                .and_then(|parts| config::project_root(&project).map(|(cwd, _)| (cwd, parts)));
            match root {
                Ok((cwd, parts)) => {
                    let (app, out, ask) = (app.clone(), out.clone(), v.clone());
                    std::thread::spawn(move || {
                        let (result, retried) =
                            crate::aigen_limit::run_asked(&ask, |ai, account| {
                                crate::aigen::generate_commit_message(
                                    app.clone(),
                                    project.clone(),
                                    cwd.clone(),
                                    ai.cli.clone(),
                                    ai.model.clone(),
                                    ai.effort.clone(),
                                    ai.fast,
                                    files.clone(),
                                    String::new(),
                                    crate::aigen_limit::gen_on(account),
                                    Some(parts.clone()),
                                )
                            });
                        let reply = match result {
                            Ok(message) => {
                                let mut reply = json!({ "t": "gitGenMessage", "project": project, "ok": true, "message": message });
                                crate::aigen_limit::put_retried(&mut reply, retried);
                                reply
                            }
                            Err(e) => {
                                let mut reply = json!({ "t": "gitGenMessage", "project": project, "ok": false });
                                crate::aigen_limit::put_error(&mut reply, &e);
                                reply
                            }
                        };
                        let _ = out.try_send(reply.to_string());
                    });
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "gitGenMessage", "project": project, "ok": false, "error": e }),
                )?,
            }
        }
        "gitGenPr" => {
            let project = str_field("project").unwrap_or_default();
            match config::project_root(&project) {
                Ok((cwd, _)) => {
                    let (app, out, ask) = (app.clone(), out.clone(), v.clone());
                    std::thread::spawn(move || {
                        let base = crate::git::git_default_branch(cwd.clone());
                        let (result, retried) =
                            crate::aigen_limit::run_asked(&ask, |ai, account| {
                                let title = crate::aigen::generate_pr_title(
                                    app.clone(),
                                    project.clone(),
                                    cwd.clone(),
                                    ai.cli.clone(),
                                    ai.model.clone(),
                                    ai.effort.clone(),
                                    ai.fast,
                                    base.clone(),
                                    crate::aigen_limit::gen_on(account),
                                )?;
                                let body = crate::aigen::generate_pr_description(
                                    app.clone(),
                                    project.clone(),
                                    cwd.clone(),
                                    ai.cli.clone(),
                                    ai.model.clone(),
                                    ai.effort.clone(),
                                    ai.fast,
                                    base.clone(),
                                    crate::aigen_limit::gen_on(account),
                                )?;
                                Ok((title, body))
                            });
                        let reply = match result {
                            Ok((title, body)) => {
                                let mut reply = json!({ "t": "gitGenPr", "project": project, "ok": true, "title": title, "body": body });
                                crate::aigen_limit::put_retried(&mut reply, retried);
                                reply
                            }
                            Err(e) => {
                                let mut reply =
                                    json!({ "t": "gitGenPr", "project": project, "ok": false });
                                crate::aigen_limit::put_error(&mut reply, &e);
                                reply
                            }
                        };
                        let _ = out.try_send(reply.to_string());
                    });
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "gitGenPr", "project": project, "ok": false, "error": e }),
                )?,
            }
        }
        "gitCreatePr" => {
            let project = str_field("project").unwrap_or_default();
            let title = str_field("title").unwrap_or_default();
            let body = str_field("body").unwrap_or_default();
            let draft = v.get("draft").and_then(Value::as_bool);
            let close_issue = v.get("closeIssue").and_then(Value::as_bool);
            match config::project_root(&project) {
                Ok((cwd, _)) => {
                    let out = out.clone();
                    std::thread::spawn(move || {
                        let base = crate::git::git_default_branch(cwd.clone());
                        let reply = match crate::git::create_pull_request(
                            cwd,
                            title,
                            body,
                            base,
                            draft,
                            close_issue,
                        ) {
                            Ok(url) => {
                                json!({ "t": "gitCreatePr", "project": project, "ok": true, "url": url })
                            }
                            Err(e) => {
                                json!({ "t": "gitCreatePr", "project": project, "ok": false, "error": e })
                            }
                        };
                        let _ = out.try_send(reply.to_string());
                    });
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "gitCreatePr", "project": project, "ok": false, "error": e }),
                )?,
            }
        }
        // The user's enabled composer AI actions (~/.lpm/composer-actions.json),
        // so the phone can offer the same rewrite buttons the desktop composer does.
        "composerActions" => {
            send(
                ws,
                json!({ "t": "composerActions", "actions": composer_actions_enabled() }),
            )?;
        }
        // Headless AI rewrite of the composer text, mirroring desktop's
        // transform_text. `variants` (1..=5) fan out as parallel worker-thread runs;
        // each replies a `transform` frame as it settles, then one `transformDone`
        // once all have. AI params come from persisted settings (git_ai_opts), the
        // same source the git AI generators use. A failed variant is ok:false but
        // doesn't fail the batch unless every variant fails.
        "transform" => {
            let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
            let project = str_field("project").unwrap_or_default();
            let instruction = str_field("instruction").unwrap_or_default();
            let text = str_field("text").unwrap_or_default();
            let variants = v
                .get("variants")
                .and_then(Value::as_u64)
                .unwrap_or(1)
                .clamp(1, 5) as usize;
            match config::project_root(&project) {
                Ok((cwd, _)) => {
                    let (cli, model, effort, fast) = git_ai_opts();
                    let project_opt = if project.is_empty() {
                        None
                    } else {
                        Some(project.clone())
                    };
                    let remaining = Arc::new(AtomicUsize::new(variants));
                    let any_ok = Arc::new(AtomicBool::new(false));
                    for idx in 0..variants {
                        let instr = if variants == 1 {
                            instruction.clone()
                        } else {
                            variant_instruction(&instruction, idx, variants)
                        };
                        let (app, out) = (app.clone(), out.clone());
                        let (cwd, cli, model, effort) =
                            (cwd.clone(), cli.clone(), model.clone(), effort.clone());
                        let (text, project_opt, req_id) =
                            (text.clone(), project_opt.clone(), req_id.clone());
                        let (remaining, any_ok) = (remaining.clone(), any_ok.clone());
                        std::thread::spawn(move || {
                            let reply = match crate::aigen::transform_text(
                                app,
                                project_opt,
                                cwd,
                                cli,
                                model,
                                effort,
                                fast,
                                instr,
                                text,
                                String::new(),
                            ) {
                                Ok(t) => {
                                    any_ok.store(true, Ordering::SeqCst);
                                    json!({ "t": "transform", "reqId": req_id, "idx": idx, "ok": true, "text": t })
                                }
                                Err(e) => {
                                    let mut reply = json!({ "t": "transform", "reqId": req_id, "idx": idx, "ok": false });
                                    crate::aigen_limit::put_error(&mut reply, &e);
                                    reply
                                }
                            };
                            let _ = out.try_send(reply.to_string());
                            if remaining.fetch_sub(1, Ordering::SeqCst) == 1 {
                                let _ = out.try_send(
                                    json!({ "t": "transformDone", "reqId": req_id, "ok": any_ok.load(Ordering::SeqCst) })
                                        .to_string(),
                                );
                            }
                        });
                    }
                }
                Err(e) => {
                    send(
                        ws,
                        json!({ "t": "transform", "reqId": req_id, "idx": 0, "ok": false, "error": e }),
                    )?;
                    send(
                        ws,
                        json!({ "t": "transformDone", "reqId": req_id, "ok": false }),
                    )?;
                }
            }
        }
        // Service discovery: the project's services with their pane index (for
        // serviceLogs) and running state. Runs on a worker thread — spawn_info
        // reads the filesystem. When the project isn't running,
        // every declared service is reported with running:false and no pane index.
        "services" => {
            let project = str_field("project").unwrap_or_default();
            let run_state = app.state::<services::ServiceState>().get(&project);
            let out = out.clone();
            std::thread::spawn(move || {
                let reply = match config::spawn_info(&project) {
                    Ok(info) => {
                        let running = crate::sessions::running_sessions().contains(&info.session);
                        let run_state = if running {
                            services::run_state_from_session(&info.session, info.services.keys())
                                .unwrap_or(run_state)
                        } else {
                            run_state
                        };
                        let svc = |name: &str, pane: Option<usize>, run: bool| {
                            let s = info.services.get(name).cloned().unwrap_or_default();
                            json!({ "name": name, "paneIndex": pane, "running": run,
                                "cmd": s.cmd, "port": s.port })
                        };
                        let services: Vec<Value> = if running {
                            // A service whose process ended keeps its pane (and logs)
                            // but isn't running: a switch flipped on it must start it.
                            let ended = crate::sessions::ended_services(&info.session);
                            config::resolve_running_services(&info, &run_state)
                                .iter()
                                .enumerate()
                                .map(|(i, n)| match ended.get(n.as_str()) {
                                    Some(code) => {
                                        let mut o = svc(n, Some(i), false);
                                        o["exited"] = json!(true);
                                        o["exitCode"] = json!(code);
                                        o
                                    }
                                    None => svc(n, Some(i), true),
                                })
                                .collect()
                        } else {
                            info.services.keys().map(|n| svc(n, None, false)).collect()
                        };
                        json!({ "t": "services", "project": project, "ok": true,
                            "running": running, "services": services })
                    }
                    Err(e) => {
                        json!({ "t": "services", "project": project, "ok": false, "error": e })
                    }
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        // Capture a running service pane's recent output, reusing
        // get_service_logs. Off-thread work, so it runs on a worker thread and
        // replies via the outbound queue. Lines are capped at 200.
        "serviceLogs" => {
            let project = str_field("project").unwrap_or_default();
            let pane_index = v.get("paneIndex").and_then(Value::as_i64).unwrap_or(0);
            let lines = v
                .get("lines")
                .and_then(Value::as_i64)
                .unwrap_or(200)
                .clamp(1, 200);
            let out = out.clone();
            std::thread::spawn(move || {
                let reply = match crate::log_streaming::get_service_logs(
                    project.clone(),
                    pane_index,
                    lines,
                ) {
                    Ok(text) => {
                        json!({ "t": "serviceLogs", "project": project, "paneIndex": pane_index,
                        "ok": true, "text": text })
                    }
                    Err(e) => {
                        json!({ "t": "serviceLogs", "project": project, "paneIndex": pane_index,
                        "ok": false, "error": e })
                    }
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        // Live logs for the phone's logs sheet: push one service pane's output as it
        // changes (see remote_service_logs). Kept in `watches` beside the git
        // watchers, so it stops on unwatch, connection close and revocation alike.
        // Watching again restarts it, which pushes the current output at once.
        "serviceLogsWatch" | "serviceLogsUnwatch" => {
            let project = str_field("project").unwrap_or_default();
            let pane_index = v.get("paneIndex").and_then(Value::as_i64).unwrap_or(0);
            let key = crate::remote_service_logs::key(&project, pane_index);
            if let Some(w) = watches.remove(&key) {
                w.stop.store(true, Ordering::SeqCst);
            }
            if t == "serviceLogsWatch" {
                let stop = crate::remote_service_logs::start(
                    project,
                    pane_index,
                    out.clone(),
                    away.clone(),
                );
                watches.insert(
                    key,
                    RemoteWatch {
                        stop,
                        ..Default::default()
                    },
                );
            }
        }
        // A take recorded on the phone and transcribed here (see remote/dictation).
        // Kept in `watches` too, so a phone that goes away ends it.
        "dictateStart" | "dictateAudio" | "dictateStop" | "dictateCancel" => {
            dictation::handle(out, app, device_id, watches, t, &v)
        }
        // Paginated history query (keyset, page 60), mirroring the desktop popover:
        // this Mac's history merged with every connected paired computer's.
        // `project` scopes to that project (else all); `favoritesOnly`/`folder`
        // select a collection; `before` = the previous page's last {at, seq,
        // machine} cursor. Items carry the cursor fields (at, seq, machine) so the
        // phone can request the next page. Replies off the read loop, since a
        // paired computer answers over the network, in the order asked.
        "historyQuery" => {
            let project = str_field("project").unwrap_or_default();
            let (scope, project_name) = if project.is_empty() {
                ("all".to_string(), String::new())
            } else {
                ("project".to_string(), project.clone())
            };
            let favorites_only = v
                .get("favoritesOnly")
                .and_then(Value::as_bool)
                .unwrap_or(false);
            let folder = str_field("folder").unwrap_or_default();
            let collection = if favorites_only {
                "favorites".to_string()
            } else if !folder.is_empty() {
                folder
            } else {
                String::new()
            };
            let before = v.get("before");
            let cursor_at = before.and_then(|b| b.get("at")).and_then(Value::as_i64);
            let cursor_seq = before.and_then(|b| b.get("seq")).and_then(Value::as_i64);
            let cursor_machine = before
                .and_then(|b| b.get("machine"))
                .and_then(Value::as_str)
                .map(str::to_string);
            const PAGE: i64 = 60;
            let input = crate::message_history::QueryInput {
                scope,
                project_name,
                collection,
                search: str_field("search").unwrap_or_default(),
                cursor_at,
                cursor_seq,
                limit: PAGE + 1,
                machines: true,
                cursor_machine,
                ..Default::default()
            };
            let (app, out) = (app.clone(), out.clone());
            crate::message_history_machines::in_order(move || {
                let rows = crate::message_history_machines::query(&app, &input).unwrap_or_default();
                let has_more = rows.len() as i64 > PAGE;
                let items: Vec<Value> = rows
                    .iter()
                    .take(PAGE as usize)
                    .map(|r| {
                        json!({
                            "id": r.id, "text": r.text, "images": r.images, "timestamp": r.at,
                            "favorite": r.favorite, "folder": r.folder_id,
                            "kind": if r.is_draft { "draft" } else { "sent" },
                            "project": crate::message_history_machines::raw_name(&r.project_name),
                            "at": r.at, "seq": r.seq,
                            "sends": r.sends,
                            "machine": r.machine, "machineName": r.machine_name,
                        })
                    })
                    .collect();
                let reply = json!({ "t": "historyQuery", "items": items, "hasMore": has_more });
                let _ = out.try_send(reply.to_string());
            });
        }
        // Save the composer's current text as an unsent draft (kept in shared
        // history, badged as a draft). `message` is the draft text; project/id/label/
        // images are optional context, and `draft` the draft it was opened from,
        // which is updated instead.
        "historySaveDraft" => {
            let text = str_field("message")
                .or_else(|| {
                    v.get("message")
                        .and_then(|m| m.get("text"))
                        .and_then(Value::as_str)
                        .map(str::to_string)
                })
                .unwrap_or_default();
            if !text.trim().is_empty() {
                let images = v
                    .get("images")
                    .and_then(Value::as_object)
                    .map(|o| {
                        o.iter()
                            .filter_map(|(k, val)| val.as_str().map(|s| (k.clone(), s.to_string())))
                            .collect()
                    })
                    .unwrap_or_default();
                let input = history_input::of(&v, text, images);
                let app = app.clone();
                crate::message_history_machines::in_order(move || {
                    let _ = crate::message_history::message_history_save_draft(
                        app.clone(),
                        app.state::<crate::message_history::MessageHistoryState>(),
                        input,
                    );
                });
            }
            send(ws, json!({ "t": "historySaveDraft", "ok": true }))?;
        }
        // A paired computer's row (`peer-{slug}-{id}`) is changed on that computer,
        // off the read loop and in order with the history it changes.
        "historyToggleFavorite" => {
            let id = str_field("id").unwrap_or_default();
            let scope = crate::message_history_repeats::scope_or_project(str_field("scope"));
            let (app, out) = (app.clone(), out.clone());
            crate::message_history_machines::in_order(move || {
                let toggled = crate::message_history::toggle_favorite(
                    &app,
                    &app.state::<crate::message_history::MessageHistoryState>(),
                    &id,
                    &scope,
                );
                let reply = match toggled {
                    Ok(fav) => {
                        json!({ "t": "historyToggleFavorite", "id": id, "ok": true, "favorite": fav })
                    }
                    Err(e) => {
                        json!({ "t": "historyToggleFavorite", "id": id, "ok": false, "error": e })
                    }
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        // Move a message into a folder, or omit `folder` to remove it from its folder.
        "historySetFolder" => {
            let id = str_field("id").unwrap_or_default();
            let folder = str_field("folder");
            let r = if crate::message_history_machines::split_peer_name(&id).is_some() {
                Err("Folders are kept on each computer".to_string())
            } else {
                crate::message_history_folders::message_history_set_folder(
                    app.state::<crate::message_history::MessageHistoryState>(),
                    id,
                    folder,
                    str_field("scope"),
                )
            };
            send(ws, result_reply("historySetFolder", r))?;
        }
        "historyDelete" => {
            let id = str_field("id").unwrap_or_default();
            let scope = str_field("scope");
            let (app, out) = (app.clone(), out.clone());
            crate::message_history_machines::in_order(move || {
                let r = crate::message_history::message_history_delete(
                    app.clone(),
                    app.state::<crate::message_history::MessageHistoryState>(),
                    id,
                    scope,
                );
                let reply = match r {
                    Ok(deleted) => json!({ "t": "historyDelete", "ok": true, "deleted": deleted }),
                    Err(e) => json!({ "t": "historyDelete", "ok": false, "error": e }),
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        // Undo of a delete: `message` is what historyDelete answered as `deleted`.
        "historyRestore" => {
            let message = serde_json::from_value(v.get("message").cloned().unwrap_or_default());
            let (app, out) = (app.clone(), out.clone());
            crate::message_history_machines::in_order(move || {
                let r = message.map_err(|e| e.to_string()).and_then(|message| {
                    crate::message_history_undo::message_history_restore(
                        app.clone(),
                        app.state::<crate::message_history::MessageHistoryState>(),
                        message,
                    )
                });
                let _ = out.try_send(result_reply("historyRestore", r).to_string());
            });
        }
        "historyFolders" => {
            let folders = crate::message_history_folders::message_history_folders(
                app.state::<crate::message_history::MessageHistoryState>(),
            )
            .unwrap_or_default();
            let folders = serde_json::to_value(folders).unwrap_or_else(|_| json!([]));
            send(ws, json!({ "t": "historyFolders", "folders": folders }))?;
        }
        "historyCreateFolder" => {
            let name = str_field("name").unwrap_or_default();
            match crate::message_history_folders::message_history_create_folder(
                app.state::<crate::message_history::MessageHistoryState>(),
                name,
            ) {
                Ok(f) => send(
                    ws,
                    json!({ "t": "historyCreateFolder", "ok": true,
                    "folder": serde_json::to_value(f).unwrap_or_else(|_| json!({})) }),
                )?,
                Err(e) => send(
                    ws,
                    json!({ "t": "historyCreateFolder", "ok": false, "error": e }),
                )?,
            }
        }
        // Its messages stay in it; an empty name leaves it as it is called.
        "historyRenameFolder" => {
            let r = crate::message_history_folders::message_history_rename_folder(
                app.state::<crate::message_history::MessageHistoryState>(),
                str_field("id").unwrap_or_default(),
                str_field("name").unwrap_or_default(),
            );
            send(ws, result_reply("historyRenameFolder", r))?;
        }
        // Delete a folder (its messages are un-filed, not deleted). Accepts the
        // folder `id`, or resolves a `name` to its id.
        "historyDeleteFolder" => {
            let id = match str_field("id").filter(|s| !s.is_empty()) {
                Some(id) => Some(id),
                None => {
                    let name = str_field("name").unwrap_or_default();
                    crate::message_history_folders::message_history_folders(
                        app.state::<crate::message_history::MessageHistoryState>(),
                    )
                    .unwrap_or_default()
                    .into_iter()
                    .find(|f| f.name == name)
                    .map(|f| f.id)
                }
            };
            match id {
                Some(id) => {
                    let r = crate::message_history_folders::message_history_delete_folder(
                        app.state::<crate::message_history::MessageHistoryState>(),
                        id,
                    );
                    send(ws, result_reply("historyDeleteFolder", r))?;
                }
                None => send(
                    ws,
                    json!({ "t": "historyDeleteFolder", "ok": false, "error": "folder not found" }),
                )?,
            }
        }
        // ---- Add / import / clone projects ----------------------------------
        // Browse the Mac's folders so the phone can pick a root for a new or
        // imported project without a native dialog. Fast, inline.
        "listDirs" => {
            let path = str_field("path").unwrap_or_default();
            let reply = match crate::files::list_dirs(path) {
                Ok(d) => json!({ "t": "listDirs", "ok": true, "path": d.path,
                "parent": d.parent, "dirs": d.dirs }),
                Err(e) => json!({ "t": "listDirs", "ok": false, "error": e }),
            };
            send(ws, reply)?;
        }
        // The Mac's ~/.ssh/config Host aliases, for the Add-SSH-project picker.
        "listSshHosts" => {
            let reply = match crate::sshconfig::list_ssh_hosts() {
                Ok(hosts) => json!({ "t": "listSshHosts", "ok": true, "hosts": hosts }),
                Err(e) => json!({ "t": "listSshHosts", "ok": false, "error": e }),
            };
            send(ws, reply)?;
        }
        // Create a new empty project OR register an existing folder. create_dir_all
        // + a config write is fast, so inline; create_project emits projects-changed.
        // The reply names the project as it landed: a taken name gets a suffix,
        // and a folder that is already a project answers with that project.
        "createProject" => {
            let name = str_field("name").unwrap_or_default();
            let root = str_field("root").unwrap_or_default();
            let reply = match crate::projects_crud::create_project(app.clone(), name.clone(), root)
            {
                Ok(adopted) => json!({ "t": "createProject", "ok": true,
                "name": adopted.name, "existing": adopted.existing, "services": adopted.services }),
                Err(e) => json!({ "t": "createProject", "ok": false, "name": name, "error": e }),
            };
            send(ws, reply)?;
        }
        // Add an SSH (remote) project. Inline — writes a config file, no network.
        "createSshProject" => {
            let name = str_field("name").unwrap_or_default();
            match serde_json::from_value::<crate::projects_crud::SshConfig>(
                v.get("ssh").cloned().unwrap_or_else(|| json!({})),
            ) {
                Ok(ssh) => {
                    let r =
                        crate::projects_crud::create_ssh_project(app.clone(), name.clone(), ssh);
                    let mut reply = result_reply("createSshProject", r);
                    reply["name"] = json!(name);
                    send(ws, reply)?;
                }
                Err(e) => send(
                    ws,
                    json!({ "t": "createSshProject", "ok": false, "name": name, "error": e.to_string() }),
                )?,
            }
        }
        // Clone a git repo into a new project. The clone is network-blocking, so
        // run it on a worker thread and reply through the out-queue (mirrors
        // saveJob). create_project_from_clone validates synchronously inside and
        // emits projects-changed on success.
        "cloneProject" => {
            let name = str_field("name").unwrap_or_default();
            let url = str_field("url").unwrap_or_default();
            let branch = str_field("branch").unwrap_or_default();
            let dest_parent = str_field("destParent").unwrap_or_default();
            let (app, out) = (app.clone(), out.clone());
            std::thread::spawn(move || {
                let r = crate::projects_crud::create_project_from_clone(
                    app,
                    name.clone(),
                    url,
                    branch,
                    dest_parent,
                    None,
                );
                let services = r.clone().unwrap_or_default();
                let mut reply = result_reply("cloneProject", r.map(|_| ()));
                reply["name"] = json!(name);
                reply["services"] = json!(services);
                let _ = out.try_send(reply.to_string());
            });
        }
        // ---- Raw YAML config (comment-preserving) ---------------------------
        // Read a config layer's exact text so the phone's YAML editor round-trips
        // it verbatim. Fast, inline.
        "readConfig" => {
            let project = str_field("project").unwrap_or_default();
            let layer = str_field("layer").unwrap_or_default();
            send(ws, read_config_reply(&project, &layer))?;
        }
        // Write a config layer's exact text back (comments preserved). Goes
        // through the shared config_cmds writers (duplicate-parent + rename
        // routing, which emit projects-changed), on a worker thread.
        "saveConfig" => {
            let project = str_field("project").unwrap_or_default();
            let layer = str_field("layer").unwrap_or_default();
            let content = str_field("content").unwrap_or_default();
            let (app, out) = (app.clone(), out.clone());
            std::thread::spawn(move || {
                let _editing = crate::config_edit::editing();
                let reply = save_config_reply(&app, &project, &layer, content);
                let _ = out.try_send(reply.to_string());
            });
        }
        // ---- Structured config reads (seed the phone's edit forms) ----------
        "serviceBody" => {
            let project = str_field("project").unwrap_or_default();
            let key = str_field("key").unwrap_or_default();
            let reply = match crate::config_edit::service_body(&project, &key) {
                Ok((body, source)) => json!({ "t": "serviceBody", "ok": true,
                "project": project, "key": key, "body": body, "source": source }),
                Err(e) => json!({ "t": "serviceBody", "ok": false,
                "project": project, "key": key, "error": e }),
            };
            send(ws, reply)?;
        }
        "actionBody" => {
            let project = str_field("project").unwrap_or_default();
            let key = str_field("key").unwrap_or_default();
            let reply = match crate::config_edit::action_body(&project, &key) {
                Ok((body, section, source)) => json!({ "t": "actionBody", "ok": true,
                "project": project, "key": key, "body": body, "section": section, "source": source }),
                Err(e) => json!({ "t": "actionBody", "ok": false,
                "project": project, "key": key, "error": e }),
            };
            send(ws, reply)?;
        }
        // ---- Structured config writes ---------------------------------------
        // serde_norway surgical edits (DATA preserved, comments reflow — the same
        // tradeoff as saveJob). Each runs on a worker thread, emits
        // projects-changed on success, and replies through the out-queue.
        "saveService" => {
            let project = str_field("project").unwrap_or_default();
            let key = str_field("key").unwrap_or_default();
            let payload = v.get("payload").cloned().unwrap_or_else(|| json!({}));
            let previous_key = str_field("previousKey");
            let profiles = v.get("profiles").and_then(Value::as_array).map(|a| {
                a.iter()
                    .filter_map(|x| x.as_str().map(str::to_string))
                    .collect::<Vec<_>>()
            });
            let (app, out) = (app.clone(), out.clone());
            std::thread::spawn(move || {
                let r = crate::config_edit::save_service(
                    &project,
                    &key,
                    &payload,
                    previous_key.as_deref(),
                    profiles.as_deref(),
                );
                let reply = match &r {
                    Ok(()) => {
                        let _ = app.emit("projects-changed", ());
                        json!({ "t": "saveService", "ok": true, "project": project, "key": key })
                    }
                    Err(e) => {
                        json!({ "t": "saveService", "ok": false, "project": project, "key": key, "error": e })
                    }
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        "deleteService" => {
            let project = str_field("project").unwrap_or_default();
            let key = str_field("key").unwrap_or_default();
            let (app, out) = (app.clone(), out.clone());
            std::thread::spawn(move || {
                // Stopped while the config still has it: after that nothing can.
                let state = app.state::<services::ServiceState>();
                let r = services::close_service(&app, &state, &project, &key)
                    .and_then(|()| crate::config_edit::delete_service(&project, &key));
                let reply = match &r {
                    Ok(()) => {
                        let _ = app.emit("projects-changed", ());
                        json!({ "t": "deleteService", "ok": true, "project": project, "key": key })
                    }
                    Err(e) => {
                        json!({ "t": "deleteService", "ok": false, "project": project, "key": key, "error": e })
                    }
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        "saveProfile" => {
            let project = str_field("project").unwrap_or_default();
            let name = str_field("name").unwrap_or_default();
            let services: Vec<String> = v
                .get("services")
                .and_then(Value::as_array)
                .map(|a| {
                    a.iter()
                        .filter_map(|x| x.as_str().map(str::to_string))
                        .collect()
                })
                .unwrap_or_default();
            let previous_name = str_field("previousName");
            let (app, out) = (app.clone(), out.clone());
            std::thread::spawn(move || {
                let r = crate::config_edit::save_profile(
                    &project,
                    &name,
                    &services,
                    previous_name.as_deref(),
                );
                let reply = match &r {
                    Ok(()) => {
                        let _ = app.emit("projects-changed", ());
                        json!({ "t": "saveProfile", "ok": true, "project": project, "name": name })
                    }
                    Err(e) => {
                        json!({ "t": "saveProfile", "ok": false, "project": project, "name": name, "error": e })
                    }
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        "deleteProfile" => {
            let project = str_field("project").unwrap_or_default();
            let name = str_field("name").unwrap_or_default();
            let (app, out) = (app.clone(), out.clone());
            std::thread::spawn(move || {
                let r = crate::config_edit::delete_profile(&project, &name);
                let reply = match &r {
                    Ok(()) => {
                        let _ = app.emit("projects-changed", ());
                        json!({ "t": "deleteProfile", "ok": true, "project": project, "name": name })
                    }
                    Err(e) => {
                        json!({ "t": "deleteProfile", "ok": false, "project": project, "name": name, "error": e })
                    }
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        "saveAction" => {
            let project = str_field("project").unwrap_or_default();
            let key = str_field("key").unwrap_or_default();
            let payload = v.get("payload").cloned().unwrap_or_else(|| json!({}));
            let previous_key = str_field("previousKey");
            let section = str_field("section");
            let (app, out) = (app.clone(), out.clone());
            std::thread::spawn(move || {
                let r = crate::config_edit::save_action(
                    &project,
                    &key,
                    &payload,
                    previous_key.as_deref(),
                    section.as_deref(),
                );
                let reply = match &r {
                    Ok(()) => {
                        let _ = app.emit("projects-changed", ());
                        json!({ "t": "saveAction", "ok": true, "project": project, "key": key })
                    }
                    Err(e) => {
                        json!({ "t": "saveAction", "ok": false, "project": project, "key": key, "error": e })
                    }
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        "deleteAction" => {
            let project = str_field("project").unwrap_or_default();
            let key = str_field("key").unwrap_or_default();
            let (app, out) = (app.clone(), out.clone());
            std::thread::spawn(move || {
                let r = crate::config_edit::delete_action(&project, &key);
                let reply = match &r {
                    Ok(()) => {
                        let _ = app.emit("projects-changed", ());
                        json!({ "t": "deleteAction", "ok": true, "project": project, "key": key })
                    }
                    Err(e) => {
                        json!({ "t": "deleteAction", "ok": false, "project": project, "key": key, "error": e })
                    }
                };
                let _ = out.try_send(reply.to_string());
            });
        }
        // Grouped rather than spelled out here: both families are worker-backed
        // shims over the desktop's own stores, and this match is long enough.
        "memory" | "memorySession" | "memorySearch" | "memorySave" | "memoryDelete" => {
            crate::remote_memory::handle(out, t, &v)
        }
        "lpmCommands"
        | "lpmCommandSave"
        | "lpmCommandDelete"
        | "lpmCommandFolder"
        | "lpmCommandExpand"
        | "lpmCommandOtherFolder"
        | "lpmCommandConvert"
        | "lpmSkillShare"
        | "lpmSkillUpdates"
        | "lpmSkillChanges"
        | "lpmSkillUpdate" => crate::remote_lpm_commands::handle(app, out, t, &v),
        "lpmCommandUsed" => crate::remote_lpm_commands::command_used(app, &v),
        "mcpServers" | "mcpServer" | "mcpServerSave" | "mcpServerRemove" | "mcpServerEnabled" => {
            crate::remote_mcp_servers::handle(app, out, t, &v)
        }
        "machines" | "machinePair" | "machineStep" => {
            crate::remote_machines::handle(app, out, t, &v)
        }
        "gitHistory" | "gitHistorySearch" | "gitCommitFiles" | "gitCommitPatch" => {
            crate::remote_history::handle(out, t, &v)
        }
        "gitAuto" | "gitAutoState" | "gitAutoCancel" | "gitAutoSwitchBase" => {
            crate::remote_git_auto::handle(app, out, t, &v)
        }
        "notesChats" | "notesCreateChat" | "notesRenameChat" | "notesPinChat"
        | "notesDeleteChat" | "notesMessages" | "notesAddMessage" | "notesEditMessage"
        | "notesDeleteMessage" | "notesSearch" | "notesSearchOthers" | "notesMentions" | "notesAttachment" => {
            crate::remote_notes::handle(app, out, t, &v)
        }
        "updateCheck" | "updateInstall" | "updateCancel" | "updateSchedule"
        | "updateUnschedule" => crate::remote_update::handle(app, out, t, &v),
        "disk" | "diskClean" => disk_free::handle(app, out, t),
        "power" | "lockScreen" | "sleepNow" | "sleepWhenIdle" => power::handle(app, out, t, &v),
        "keepAwake" | "keepAwakeSet" => {
            let reply = crate::keepawake_cmds::answer_phone(t, &v);
            let _ = out.try_send(reply.to_string());
        }
        "claudeAccounts" | "setClaudeAccount" | "readUsage" => {
            crate::remote_claude::handle(app, out, t, &v)
        }
        "codexAccounts" | "setCodexAccount" => crate::remote_codex::handle(app, out, t, &v),
        "gitChecks" | "gitChecksRerun" | "gitCommitChecks" | "gitMergePr" => {
            crate::remote_ci::handle(out, t, &v)
        }
        "ciFixLoop" => crate::remote_ci::handle_fix_loop(app, out, &v),
        "gitMergePrWhenReady" | "gitMergePrCancel" => {
            crate::remote_ci::handle_merge_watch(app, out, t, &v)
        }
        "runAfterList" | "runAfterOptions" | "runAfterArm" | "runAfterCancel" => {
            crate::remote_run_after::handle(app, out, t, &v)
        }
        "actionPopup" => crate::remote_popup::handle(out, &v, crate::config::popup::View::Popup),
        "actionApp" => crate::remote_popup::handle(out, &v, crate::config::popup::View::App),
        "gitTurnFiles" | "gitTurnDiffs" => last_turn::handle(app, out, t, &v),
        "envSecrets" | "envSecretSave" | "onePasswordItems" | "onePasswordFields" => {
            env_secrets::handle(out, t, &v)
        }
        "gitScanSecrets" | "gitFileParts" | "gitBranchFiles" | "gitBranchDiffs"
        | "gitPrDiscussion" => review::handle(out, t, &v),
        "gitIssues" | "gitIssue" => issues::handle(out, t, &v),
        "mergedCopies" => merged_copies::handle(hub, app, out, &v),
        "startFromIssue" => issue_start::handle(hub, app, out, &v),
        "talkPlan" => talk::plan(out, app, &v),
        "talkRun" => send(ws, talk::run(hub, app, &v))?,
        // Its pictures are read and written off the read loop.
        "todoAdd" if v.get("pictures").is_some() => {
            let (hub, app, out) = (hub.clone(), app.clone(), out.clone());
            std::thread::spawn(move || {
                let _ = out.try_send(todos::handle(&hub, &app, "todoAdd", &v).to_string());
            });
        }
        "todos" | "todoAdd" | "todoUpdate" | "todoMove" | "todoRemove" | "todoRun" => {
            send(ws, todos::handle(hub, app, t, &v))?;
        }
        "todoResult" => todo_result::handle(hub, app, out, &v),
        "queued" | "queuePrompt" | "queuedSendNow" | "queuedResume" | "queuedRemove" => {
            send(ws, queued::handle(hub, app, t, &v))?;
        }
        "continueWithModel" | "continueAtReset" => {
            send(ws, limit_ways::handle(hub, app, t, &v))?;
        }
        "gitCheckLog" => check_log::handle(out, &v),
        "gitReviewThreads" | "gitReviewReply" | "gitReviewResolve" => {
            pr_threads::handle(out, t, &v)
        }
        t if pr_review::VERBS.contains(&t) => pr_review::handle(out, t, &v),
        "gitMergeResolve"
        | "gitMergeStop"
        | "gitMergeAbort"
        | "gitMergeContinue"
        | "gitConflictTake"
        | "gitConflictResolved" => conflicts::handle(app, out, t, &v),
        "copySetupOutput" | "stopCopySetup" | "copyMerge" | "copyMergeInto" => {
            copy_work::handle(out, t, &v)
        }
        "writeFile" => file_write::handle(out, &v),
        "makeDir" => send(ws, new_folder::reply(&v))?,
        "checkSshProject" => ssh_check::handle(out, &v),
        "answers" => {
            let id = str_field("id").unwrap_or_default();
            let session = match v.get("session") {
                Some(past) => crate::remote_answers::AgentSession::from_value(past),
                None => hub.agent_session(&id),
            };
            crate::remote_answers::handle(out, &v, session)
        }
        // The conversation behind a terminal's Conversation view, kept in `watches`
        // beside the live logs. Watching again starts over with the whole list.
        "conversationWatch" | "conversationUnwatch" => {
            let key = conversation::key(
                &str_field("id").unwrap_or_default(),
                &str_field("agent").unwrap_or_default(),
            );
            if let Some(w) = watches.remove(&key) {
                w.stop.store(true, Ordering::SeqCst);
            }
            if t == "conversationWatch" {
                let (stop, kept) = conversation::watch(hub, app, out.clone(), &v, away.clone());
                watches.insert(
                    key,
                    RemoteWatch {
                        stop,
                        kept: Some(kept),
                        ..Default::default()
                    },
                );
            }
        }
        "conversationKept" => conversation::keep(watches, &v),
        "conversationPage" | "conversationDetail" | "conversationImage" | "conversationPin"
        | "conversationUnpin" => conversation::handle(hub, out, t, &v),
        "answerVideo" | "answerVideoRemake" | "answerVideoRemove" => {
            answer_video::handle(hub, app, out, device_id, t, &v);
        }
        "answerAgent" => answer::handle(hub, app, out, &v),
        "agentDialog" => send(ws, dialog::reply(hub, app, &v))?,
        "rewindAgent" => rewind::handle(hub, app, out, &v),
        "stopAgent" => stop_agent::handle(hub, app, out, &v),
        "takeBack" => take_back::handle(hub, app, out, &v),
        "setAgentMode" => agent_mode::handle(hub, app, out, &v),
        "chatModel" | "setChatModel" => chat_model::handle(app, out, &v),
        "startCheck" | "startFix" => crate::startcheck::phone::handle(app, out, t, &v),
        "undoTurns" | "undoTurnPlan" | "undoTurn" | "undoTurnRedo" | "undoFilePlan" | "undoFile" => {
            undo_turn::handle(app, out, t, &v)
        }
        "agentStatus" => agent_status::handle(hub, app, out, &v),
        "limitReminders" | "setLimitReminder" | "clearLimitReminder" => {
            send(ws, reminders::handle(app, t, &v))?;
        }
        "tellWhen" | "tellWhenCancel" | "tellWhenList" => {
            tell_when::handle(hub, app, out, device_id, t, &v);
        }
        "generateRequests" => send(ws, generate::frame())?,
        "answerGenerate" => generate::answer(app, out, &v),
        "signinRequests" => send(ws, signin::frame())?,
        "answerSignin" => signin::answer(app, out, &v),
        "stopSignins" => signin::stop(app, out),
        "tabShares" => send(ws, tab_share::frame(app))?,
        "shareTab" | "shareEdit" => tab_share::handle(app, out, t, &v),
        "wake" => send(ws, crate::wakeonlan::handle(&v))?,
        "liveActivity" => {
            let ok = live::register(hub, app, device_id, &v);
            send(ws, json!({ "t": "liveActivity", "ok": ok }))?;
        }
        "uploadBegin" | "uploadChunk" | "uploadDone" | "uploadAbort" => {
            crate::remote_upload::handle(app, out, t, &v)
        }
        _ => {}
    }
    Ok(())
}

/// The composer AI actions the phone should surface: the user's enabled actions
/// from ~/.lpm/composer-actions.json, or the built-in ones while there is no such
/// file. Each carries a stable id, icon, label, and instruction, matching the
/// desktop store's JSON shape.
fn composer_actions_enabled() -> Vec<Value> {
    let raw = crate::commands_real::load_composer_actions();
    let list = match &raw {
        Value::Array(a) => Some(a.clone()),
        Value::Object(o) => o.get("actions").and_then(Value::as_array).cloned(),
        _ => None,
    };
    list.unwrap_or_else(crate::commands_real::default_composer_actions)
        .iter()
        .filter(|a| a.get("enabled").and_then(Value::as_bool).unwrap_or(false))
        .filter_map(|a| {
            let id = a
                .get("id")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())?;
            Some(json!({
                "id": id,
                "icon": a.get("icon").and_then(Value::as_str).unwrap_or("sparkles"),
                "label": a.get("label").and_then(Value::as_str).unwrap_or(""),
                "instruction": a.get("instruction").and_then(Value::as_str).unwrap_or(""),
            }))
        })
        .collect()
}

/// Nudge a parallel transform run toward a distinct rewrite, mirroring
/// composerVariants.ts's variantInstruction so the phone's variant picker isn't
/// several near-identical outputs — the instruction still leads.
fn variant_instruction(instruction: &str, index: usize, total: usize) -> String {
    format!(
        "{instruction}\n\nGenerate variation {} of {total}: produce a distinct rewrite that differs meaningfully from the other variations in wording, structure, and emphasis, while fully following the instruction above.",
        index + 1
    )
}

fn list_projects_json(app: &AppHandle) -> Value {
    let svc = app.state::<services::ServiceState>();
    let status = app.state::<Arc<StatusStore>>();
    let mut projects =
        remove_copy::without_going(config::list_projects(&svc.snapshot()).unwrap_or_default());
    for p in &mut projects {
        crate::commands_real::inject_status(p, &status);
        tabs::name_agent_tabs(p, |pane| terminal_label(app, pane));
        drop_label_svgs(p);
    }
    unfinished_sync::mark(app, &mut projects);
    Value::Array(projects)
}

/// Phones draw a button's `label`, so its `labelSvg`, up to 32 KB a button, stays
/// out of a list they fetch on every change.
fn drop_label_svgs(value: &mut Value) {
    match value {
        Value::Object(fields) => {
            fields.remove("labelSvg");
            fields.values_mut().for_each(drop_label_svgs);
        }
        Value::Array(items) => items.iter_mut().for_each(drop_label_svgs),
        _ => {}
    }
}

/// The sidebar layout so the phone can render folders like the desktop:
/// (order, groups). `order` is settings.json's sidebarOrder — an interleaved list
/// of project names and "group:<id>" tokens; `groups` is groups.json's group defs
/// ({id, name, collapsed, members}). Both default to empty/absent gracefully.
pub(crate) fn sidebar_json() -> (Value, Value) {
    let order = config::load_settings()
        .get("sidebarOrder")
        .cloned()
        .unwrap_or_else(|| json!([]));
    let groups = std::fs::read(config::lpm_dir().join("groups.json"))
        .ok()
        .and_then(|b| serde_json::from_slice::<Value>(&b).ok())
        .and_then(|v| v.get("groups").cloned())
        .unwrap_or_else(|| json!([]));
    (order, groups)
}

/// `head` with the phone's sidebar added: folder order, folders and pins.
fn sidebar_reply(mut head: Value) -> Value {
    let (order, groups) = sidebar_json();
    head["order"] = order;
    head["groups"] = groups;
    head["pins"] = json!(crate::remote_pins::pins());
    head
}

/// Group freshly-created duplicate copies under a sidebar folder, replicating the
/// desktop's applySidebarLayout: match an existing folder by name (exact, then
/// case-insensitive) or create one just below the parent, append the copies to its
/// members, and persist groups.json + settings.json (sidebarOrder/projectOrder).
pub(crate) fn group_copies_into_folder(
    parent: &str,
    group_name: &str,
    copies: &[String],
) -> Result<(), String> {
    if group_name.is_empty() || copies.is_empty() {
        return Ok(());
    }
    let mut order: Vec<Value> = config::load_settings()
        .get("sidebarOrder")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let mut wrap = crate::commands_real::read_groups()?;
    let groups = wrap
        .get_mut("groups")
        .and_then(Value::as_array_mut)
        .ok_or("groups.json malformed")?;

    let name_matches = |g: &Value, ci: bool| {
        g.get("name")
            .and_then(Value::as_str)
            .map(|n| {
                let n = n.trim();
                if ci {
                    n.eq_ignore_ascii_case(group_name)
                } else {
                    n == group_name
                }
            })
            .unwrap_or(false)
    };
    let existing = groups
        .iter()
        .position(|g| name_matches(g, false))
        .or_else(|| groups.iter().position(|g| name_matches(g, true)));
    let group_id = match existing {
        Some(i) => groups[i]
            .get("id")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string(),
        None => {
            let id = uuid::Uuid::new_v4().to_string();
            groups.push(json!({ "id": id, "name": group_name, "members": [] }));
            let token = format!("group:{}", id);
            let at = (top_level_index_of(&order, groups, parent) + 1).min(order.len());
            order.insert(at, Value::String(token));
            id
        }
    };

    // Detach each copy from wherever it currently sits, then append to the folder.
    for copy in copies {
        order.retain(|t| t.as_str() != Some(copy.as_str()));
        for g in groups.iter_mut() {
            if let Some(m) = g.get_mut("members").and_then(Value::as_array_mut) {
                m.retain(|x| x.as_str() != Some(copy.as_str()));
            }
        }
        if let Some(g) = groups
            .iter_mut()
            .find(|g| g.get("id").and_then(Value::as_str) == Some(group_id.as_str()))
        {
            if let Some(m) = g.get_mut("members").and_then(Value::as_array_mut) {
                m.push(Value::String(copy.clone()));
            }
        }
    }

    persist_sidebar_layout(order, wrap)
}

/// The top-level slot of a project: its own loose index, else its folder's token
/// index, else the end of the order. Mirrors sidebarLayout.ts topLevelIndexOfProject.
fn top_level_index_of(order: &[Value], groups: &[Value], name: &str) -> usize {
    if let Some(i) = order.iter().position(|t| t.as_str() == Some(name)) {
        return i;
    }
    if let Some(g) = groups.iter().find(|g| {
        g.get("members")
            .and_then(Value::as_array)
            .map(|m| m.iter().any(|x| x.as_str() == Some(name)))
            .unwrap_or(false)
    }) {
        if let Some(id) = g.get("id").and_then(Value::as_str) {
            let token = format!("group:{}", id);
            if let Some(i) = order
                .iter()
                .position(|t| t.as_str() == Some(token.as_str()))
            {
                return i;
            }
        }
    }
    order.len()
}

// --- sidebar folder management (mirrors sidebarLayout.ts) ---------------------

/// The current sidebar layout for mutation: the `sidebarOrder` token list and the
/// groups.json wrapper (`{ "groups": [...] }`), matching group_copies_into_folder.
/// Fails when groups.json can't be read, so a change never lands on folders
/// read as none.
pub(crate) fn load_sidebar_layout() -> Result<(Vec<Value>, Value), String> {
    let order: Vec<Value> = config::load_settings()
        .get("sidebarOrder")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    Ok((order, crate::commands_real::read_groups()?))
}

/// Persist a mutated layout: rewrite groups.json and the settings sidebarOrder +
/// flattened projectOrder.
pub(crate) fn persist_sidebar_layout(order: Vec<Value>, wrap: Value) -> Result<(), String> {
    let groups = wrap
        .get("groups")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let project_order = crate::projectorder::of_layout(&order, &groups, &config::project_order());
    crate::commands_real::save_groups(wrap)?;
    config::merge_settings(json!({ "sidebarOrder": order, "projectOrder": project_order }))?;
    Ok(())
}

/// Index of the folder named `name` (exact match, then case-insensitive), matching
/// group_copies_into_folder's lookup.
fn group_index_by_name(groups: &[Value], name: &str) -> Option<usize> {
    let name = name.trim();
    let matches = |g: &Value, ci: bool| {
        g.get("name")
            .and_then(Value::as_str)
            .map(|n| {
                let n = n.trim();
                if ci {
                    n.eq_ignore_ascii_case(name)
                } else {
                    n == name
                }
            })
            .unwrap_or(false)
    };
    groups
        .iter()
        .position(|g| matches(g, false))
        .or_else(|| groups.iter().position(|g| matches(g, true)))
}

/// Create an empty folder and append its token to the top-level order (mirrors
/// addGroup). A duplicate name is allowed — the desktop permits it too.
fn sidebar_create_folder(name: &str) -> Result<(), String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("Folder name required.".into());
    }
    let (mut order, mut wrap) = load_sidebar_layout()?;
    let groups = wrap
        .get_mut("groups")
        .and_then(Value::as_array_mut)
        .ok_or("groups.json malformed")?;
    let id = uuid::Uuid::new_v4().to_string();
    groups.push(json!({ "id": id, "name": name, "members": [] }));
    order.push(Value::String(format!("group:{}", id)));
    persist_sidebar_layout(order, wrap)
}

/// The folder a phone means: by id, as two can share a name, or by its name when
/// an older phone sends only that.
fn group_index(groups: &[Value], id: Option<&str>, name: &str) -> Option<usize> {
    match id {
        Some(id) => groups
            .iter()
            .position(|g| g.get("id").and_then(Value::as_str) == Some(id)),
        None => group_index_by_name(groups, name),
    }
}

/// Rename a folder (mirrors renameGroup).
fn sidebar_rename_folder(id: Option<&str>, name: &str, new_name: &str) -> Result<(), String> {
    let new_name = new_name.trim();
    if new_name.is_empty() {
        return Err("Folder name required.".into());
    }
    let (order, mut wrap) = load_sidebar_layout()?;
    let groups = wrap
        .get_mut("groups")
        .and_then(Value::as_array_mut)
        .ok_or("groups.json malformed")?;
    let idx = group_index(groups, id, name).ok_or("Folder not found.")?;
    if let Some(m) = groups[idx].as_object_mut() {
        m.insert("name".into(), json!(new_name));
    }
    persist_sidebar_layout(order, wrap)
}

/// Delete a folder; its members spill back into the top-level order at the
/// folder's former slot, then the folder is dropped (mirrors removeGroup).
fn sidebar_delete_folder(id: Option<&str>, name: &str) -> Result<(), String> {
    let (mut order, mut wrap) = load_sidebar_layout()?;
    let groups = wrap
        .get_mut("groups")
        .and_then(Value::as_array_mut)
        .ok_or("groups.json malformed")?;
    let idx = group_index(groups, id, name).ok_or("Folder not found.")?;
    let id = groups[idx]
        .get("id")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let members: Vec<Value> = groups[idx]
        .get("members")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    groups.remove(idx);
    let token = format!("group:{}", id);
    match order
        .iter()
        .position(|t| t.as_str() == Some(token.as_str()))
    {
        Some(pos) => {
            order.splice(pos..=pos, members);
        }
        None => order.extend(members),
    }
    persist_sidebar_layout(order, wrap)
}

/// Move a project into a folder (matched by name, created if absent) or, when
/// `folder` is None, back out to the top level. Detaches from its current slot
/// first (mirrors moveIntoGroup / moveOutOfGroup).
fn sidebar_move_project(
    project: &str,
    folder_id: Option<&str>,
    folder: Option<&str>,
) -> Result<(), String> {
    if project.trim().is_empty() {
        return Err("Project required.".into());
    }
    let (mut order, mut wrap) = load_sidebar_layout()?;
    let groups = wrap
        .get_mut("groups")
        .and_then(Value::as_array_mut)
        .ok_or("groups.json malformed")?;

    order.retain(|t| t.as_str() != Some(project));
    for g in groups.iter_mut() {
        if let Some(m) = g.get_mut("members").and_then(Value::as_array_mut) {
            m.retain(|x| x.as_str() != Some(project));
        }
    }

    match folder.map(str::trim).filter(|f| !f.is_empty()) {
        Some(folder_name) => {
            let idx = match group_index(groups, folder_id, folder_name) {
                Some(i) => i,
                None => {
                    let id = uuid::Uuid::new_v4().to_string();
                    groups.push(json!({ "id": id, "name": folder_name, "members": [] }));
                    order.push(Value::String(format!("group:{}", id)));
                    groups.len() - 1
                }
            };
            if let Some(m) = groups[idx].get_mut("members").and_then(Value::as_array_mut) {
                m.push(Value::String(project.to_string()));
            }
        }
        None => order.push(Value::String(project.to_string())),
    }
    persist_sidebar_layout(order, wrap)
}

// --- project file read (phone file viewer) -----------------------------------

/// Read a project file's text, confined to the project root and refusing binary
/// content. Returns the typed `file` reply (ok true/false). `cap` caps the read at
/// ~1MB; a longer file is truncated with `truncated: true`.
fn read_project_file(cwd: &str, project: &str, path: &str) -> Value {
    const CAP: usize = 1024 * 1024;
    let err = |msg: &str| json!({ "t": "file", "project": project, "path": path, "ok": false, "error": msg });

    let root = match std::fs::canonicalize(cwd) {
        Ok(p) => p,
        Err(_) => return err("This project's folder no longer exists."),
    };
    // Resolve the target through symlinks and confine it to the root, so `..` or a
    // symlink escaping the project is rejected.
    let full = match std::fs::canonicalize(root.join(path)) {
        Ok(p) => p,
        Err(_) => return err("File not found."),
    };
    if !full.starts_with(&root) {
        return err("That file is outside the project.");
    }
    let size = match std::fs::metadata(&full) {
        Ok(m) if m.is_dir() => return err("That path is a folder, not a file."),
        Ok(m) => m.len(),
        Err(_) => return err("File not found."),
    };
    // Read at most CAP bytes so previewing a huge file doesn't balloon memory.
    let mut bytes = Vec::new();
    match std::fs::File::open(&full).map(|f| {
        use std::io::Read;
        f.take(CAP as u64 + 1).read_to_end(&mut bytes)
    }) {
        Ok(Ok(_)) => {}
        Ok(Err(e)) => return err(&e.to_string()),
        Err(e) => return err(&e.to_string()),
    }
    let truncated = size > CAP as u64 || bytes.len() > CAP;
    let slice = if bytes.len() > CAP {
        &bytes[..CAP]
    } else {
        &bytes[..]
    };
    let content = match std::str::from_utf8(slice) {
        Ok(s) => s.to_string(),
        // A truncation can split a multibyte char at the cap; keep the valid prefix
        // only when the invalid tail is that small (else it's genuinely binary).
        Err(e) if truncated && slice.len() - e.valid_up_to() <= 3 => {
            String::from_utf8_lossy(&slice[..e.valid_up_to()]).into_owned()
        }
        Err(_) => return err("This file isn't text."),
    };
    json!({ "t": "file", "project": project, "path": path, "ok": true,
        "content": content, "truncated": truncated })
}

// --- Push notifications (APNs and FCM) ---------------------------------------

/// `Device::push_platform` for an FCM registration token. APNs is the empty
/// string, which every record written before Android phones already holds.
const PUSH_PLATFORM_FCM: &str = "fcm";

/// Validate an APNs registration: token is non-empty hex ≤200 chars, env is one
/// of the two APNs environments, and key base64-decodes to 32 bytes.
fn validate_apns(token: &str, env: &str, key: &str) -> Result<(), String> {
    if token.is_empty() || token.len() > 200 || !token.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("invalid token".into());
    }
    if env != "production" && env != "sandbox" {
        return Err("invalid env".into());
    }
    validate_push_key(key)
}

/// Validate an FCM registration: the token is 1–4096 characters of FCM's
/// alphabet (letters, digits, `_`, `:`, `-`) and key base64-decodes to 32 bytes.
/// FCM has no environments, so there is no env to check.
fn validate_fcm(token: &str, key: &str) -> Result<(), String> {
    let alphabet = |c: char| c.is_ascii_alphanumeric() || matches!(c, '_' | ':' | '-');
    if token.is_empty() || token.len() > 4096 || !token.chars().all(alphabet) {
        return Err("invalid token".into());
    }
    validate_push_key(key)
}

fn validate_push_key(key: &str) -> Result<(), String> {
    match base64::engine::general_purpose::STANDARD.decode(key) {
        Ok(k) if k.len() == 32 => Ok(()),
        _ => Err("invalid key".into()),
    }
}

/// Validate a registration for `platform` ("apns" or "fcm") and return the
/// `Device::push_platform` it is stored under.
fn validate_push(
    platform: &str,
    token: &str,
    env: &str,
    key: &str,
) -> Result<&'static str, String> {
    match platform {
        "apns" => validate_apns(token, env, key).map(|()| ""),
        PUSH_PLATFORM_FCM => validate_fcm(token, key).map(|()| PUSH_PLATFORM_FCM),
        _ => Err("invalid platform".into()),
    }
}

/// One validated push registration from a phone: where its pushes go
/// (`platform` as stored on `Device::push_platform`, `token`, the APNs `env`),
/// the key they are sealed under, and which alerts it wants.
struct PushRegistration {
    platform: &'static str,
    token: String,
    env: String,
    key: String,
    prefs: PushPreferences,
    projects: notify_levels::ProjectLevels,
}

/// The registration an `apnsToken` or `pushToken` frame asks for, or why it is
/// refused. `apnsToken` is always APNs; `pushToken` names its platform.
fn push_registration(t: &str, v: &Value) -> Result<PushRegistration, String> {
    let field = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or_default();
    let platform = if t == "apnsToken" {
        "apns"
    } else {
        field("platform")
    };
    let (token, env, key) = (field("token"), field("env"), field("key"));
    let stored = validate_push(platform, token, env, key)?;
    Ok(PushRegistration {
        platform: stored,
        token: token.to_string(),
        env: if stored == PUSH_PLATFORM_FCM {
            String::new()
        } else {
            env.to_string()
        },
        key: key.to_string(),
        prefs: PushPreferences::from_notify(v.get("notify")),
        projects: notify_levels::parse(v.get("notify")),
    })
}

/// Register `reg` on the device with `device_id`, and strip the push identity
/// from every OTHER record still holding the same token on the same platform.
/// A push token uniquely identifies a physical device+app install, so any other
/// record carrying it is a stale pairing (phone reinstalled / re-scanned the QR)
/// that would otherwise keep receiving pushes under its old, fail-open prefs.
/// Stale records stay paired — only their push identity is cleared. Returns false
/// when `device_id` isn't paired.
fn apply_push_token(devices: &mut [Device], device_id: &str, reg: &PushRegistration) -> bool {
    if !devices.iter().any(|d| d.id == device_id) {
        return false;
    }
    for d in devices.iter_mut() {
        if d.id == device_id {
            d.apns_token = reg.token.clone();
            d.apns_env = reg.env.clone();
            d.push_key = reg.key.clone();
            d.push_platform = reg.platform.to_string();
            d.push_waiting = reg.prefs.waiting;
            d.push_done = reg.prefs.done;
            d.push_error = reg.prefs.error;
            d.push_automation_started = reg.prefs.automation_started;
            d.push_automation_done = reg.prefs.automation_done;
            d.push_automation_error = reg.prefs.automation_error;
            d.push_weekly_recap = reg.prefs.weekly_recap;
            d.push_ci = reg.prefs.ci;
            d.push_disk = reg.prefs.disk;
            d.push_generate = reg.prefs.generate;
            d.push_signin = reg.prefs.signin;
            d.push_share = reg.prefs.share;
            d.push_count = reg.prefs.count;
            d.push_projects = reg.projects.clone();
        } else if d.apns_token == reg.token && d.push_platform == reg.platform {
            d.apns_token.clear();
            d.apns_env.clear();
            d.push_key.clear();
            d.push_platform.clear();
        }
    }
    true
}

/// Persist a device's push identity on its config record. Returns false when the
/// device id isn't paired (a stale/forged connection).
fn set_push_token(hub: &RemoteHub, device_id: &str, reg: &PushRegistration) -> bool {
    hub.update_config(|cfg| apply_push_token(&mut cfg.devices, device_id, reg))
        .unwrap_or(false)
}

/// Clear a device's stored push token (kept paired) after the relay reports it
/// dead (HTTP 410 / Unregistered), so a stale install stops generating traffic.
fn clear_push_token(hub: &RemoteHub, device_id: &str) {
    hub.update_config(|cfg| {
        if let Some(d) = cfg.devices.iter_mut().find(|d| d.id == device_id) {
            d.apns_token.clear();
        }
    });
}

/// Given the connection-independent dedup map (per (project, status key) → last
/// pushed (value, ts)) and a project's current pushable entries, return the
/// entries whose value is new or changed — worth a push — plus the keys that
/// vanished from this project since the last event (their previously-pushed
/// notifications need withdrawing). Updates the map in place: this project's
/// vanished keys are dropped, other projects untouched.
fn dedup_status_pushes(
    seen: &mut HashMap<(String, String), (String, i64)>,
    project: &str,
    entries: &[(String, String, i64)],
) -> (Vec<(String, String, i64)>, Vec<String>) {
    let current: HashSet<&str> = entries.iter().map(|(k, _, _)| k.as_str()).collect();
    let vanished: Vec<String> = seen
        .keys()
        .filter(|(p, k)| p == project && !current.contains(k.as_str()))
        .map(|(_, k)| k.clone())
        .collect();
    seen.retain(|(p, k), _| p != project || current.contains(k.as_str()));
    let mut push = Vec::new();
    for (key, value, ts) in entries {
        let mk = (project.to_string(), key.clone());
        let changed = seen.get(&mk).map(|(v, _)| v != value).unwrap_or(true);
        if changed {
            seen.insert(mk, (value.clone(), *ts));
            push.push((key.clone(), value.clone(), *ts));
        }
    }
    (push, vanished)
}

/// The `apns-collapse-id` for an alert about a status entry: sha-256 hex of
/// `"<server_id>|<project>|<key>"` truncated to 60 chars, so a later transition on
/// the same pane replaces the shown notification instead of stacking a new one.
/// The server id keeps two Macs with same-named projects from collapsing each
/// other's notifications on a phone paired with both.
fn push_collapse_id(server_id: &str, project: &str, key: &str) -> String {
    let mut id = sha256_hex(format!("{server_id}|{project}|{key}").as_bytes());
    id.truncate(60);
    id
}

/// Seal a notification plaintext with AES-256-GCM under the device push key,
/// encoded as `nonce(12) || ciphertext || tag(16)` in standard base64 — the
/// CryptoKit `AES.GCM.SealedBox(combined:)` format the phone's extension opens.
fn seal_push(key: &[u8; 32], plaintext: &[u8]) -> Option<String> {
    let cipher = Aes256Gcm::new_from_slice(key).ok()?;
    let mut nonce = [0u8; 12];
    getrandom::fill(&mut nonce).ok()?;
    let sealed = cipher
        .encrypt(&Nonce::try_from(nonce.as_slice()).ok()?, plaintext)
        .ok()?;
    let mut out = Vec::with_capacity(nonce.len() + sealed.len());
    out.extend_from_slice(&nonce);
    out.extend_from_slice(&sealed);
    Some(base64::engine::general_purpose::STANDARD.encode(out))
}

/// A single device to notify: its id (for a 410 cleanup), the relay routing
/// fields, the decoded 32-byte push key, and its per-status delivery prefs.
struct PushDevice {
    id: String,
    token: String,
    env: String,
    /// `Device::push_platform`: empty for APNs, `PUSH_PLATFORM_FCM` for FCM.
    platform: String,
    key: [u8; 32],
    push_waiting: bool,
    push_done: bool,
    push_error: bool,
    push_automation_started: bool,
    push_automation_done: bool,
    push_automation_error: bool,
    push_weekly_recap: bool,
    push_ci: bool,
    push_disk: bool,
    push_generate: bool,
    push_signin: bool,
    push_share: bool,
    push_count: bool,
    projects: notify_levels::ProjectLevels,
}

impl PushDevice {
    /// `wants`, for an alert about `project` at the level the phone set for it.
    fn wants_in(&self, project: &str, status: &str) -> bool {
        self.wants(status)
            && notify_levels::allows(&self.projects, project, status == STATUS_WAITING)
    }

    /// An `lpm generate` request waits on the user as a waiting agent does; only a
    /// phone that can show one is told.
    fn wants_generate_in(&self, project: &str) -> bool {
        self.push_waiting
            && self.push_generate
            && notify_levels::allows(&self.projects, project, true)
    }

    /// An `lpm signin` request waits on the user as a waiting agent does; only a
    /// phone that can show one is told.
    fn wants_signin_in(&self, project: &str) -> bool {
        self.push_waiting
            && self.push_signin
            && notify_levels::allows(&self.projects, project, true)
    }

    /// Someone asks to join a shared tab, or to type in one: a person waits on
    /// the user as a waiting agent does; only a phone that can show it is told.
    fn wants_share(&self) -> bool {
        self.push_waiting && self.push_share
    }

    /// Its app icon shows how many agents wait, which only the alerts about them
    /// can raise.
    fn counts(&self) -> bool {
        self.push_waiting && self.push_count
    }

    fn wants_automation_in(&self, project: &str, result: &str) -> bool {
        self.wants_automation(result)
            && notify_levels::allows(&self.projects, project, result == "asked")
    }

    /// Whether this device opted in to notifications for the given status value.
    fn wants(&self, status: &str) -> bool {
        match status {
            STATUS_WAITING => self.push_waiting,
            STATUS_DONE => self.push_done,
            STATUS_ERROR => self.push_error,
            _ => false,
        }
    }

    fn wants_automation(&self, result: &str) -> bool {
        match result {
            "found-work" | "pending-window" => self.push_automation_started,
            "completed" => self.push_automation_done,
            "error" | "timed-out" => self.push_automation_error,
            // A run waiting on the user is the automation's "needs you" — the
            // agent preference older phones already have on.
            "asked" => self.push_waiting || self.push_automation_done,
            _ => false,
        }
    }

    fn wants_any_alert(&self) -> bool {
        self.push_waiting
            || self.push_done
            || self.push_error
            || self.push_automation_started
            || self.push_automation_done
            || self.push_automation_error
            || self.push_weekly_recap
            || self.push_ci
            || self.push_disk
    }
}

/// One notification to seal + send: the resolved terminal label, status value,
/// the entry's timestamp, its status `key` (so a later clear can find it), and
/// the `apns-collapse-id` derived from (project, key).
struct PushJob {
    terminal: String,
    terminal_id: String,
    value: String,
    ts: i64,
    key: String,
    collapse_id: String,
    /// The answers the phone may send back from the notification (answer.rs).
    actions: Vec<&'static str>,
    /// When the turn began, so a finish only quotes this turn's answer.
    turn_start: i64,
}

/// The sealed plaintext for an alert push: the status entry plus this Mac's
/// `serverId`, which the phone uses to scope notification matching so a same-named
/// project on another paired Mac isn't confused with this one. `project` stays
/// the file name every match keys off; `projectLabel` is what the phone shows,
/// since a duplicate's file name is an id. `detail` adds what a finish says
/// (push_detail.rs), its answer cut to fit one push (push_fit.rs), and `count` the
/// number for the phone's app icon.
fn alert_payload(
    server_id: &str,
    project: &str,
    project_label: &str,
    job: &PushJob,
    detail: &Value,
    count: Option<icon_count::Count>,
) -> String {
    let mut payload = json!({
        "serverId": server_id,
        "project": project,
        "projectLabel": project_label,
        "target": "terminal",
        "terminal": job.terminal,
        "terminalId": job.terminal_id,
        "status": job.value,
        "ts": job.ts,
        "key": job.key,
    });
    if !job.actions.is_empty() {
        payload["actions"] = json!(job.actions);
    }
    if let Some(fields) = detail.as_object() {
        for (field, value) in fields {
            payload[field] = value.clone();
        }
    }
    if let Some(count) = count {
        count.write(&mut payload);
    }
    push_fit::fit(&mut payload);
    payload.to_string()
}

fn automation_alert_payload(
    server_id: &str,
    project: &str,
    project_label: &str,
    job_id: &str,
    name: &str,
    status: &str,
    ts: i64,
) -> String {
    json!({
        "serverId": server_id,
        "project": project,
        "projectLabel": project_label,
        "target": "automation",
        // What the phone shows. `automationId` stays the id — it is the key the
        // phone matches on to deep-link and to withdraw the notification.
        "terminal": name,
        "automationId": job_id,
        "status": status,
        "ts": ts,
        "key": format!("automation:{job_id}"),
    })
    .to_string()
}

/// Decode a device into a `PushDevice`, or None when its push key isn't a valid
/// 32-byte AES key (so nothing could be sealed to it anyway).
fn make_push_device(d: &Device) -> Option<PushDevice> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(&d.push_key)
        .ok()?;
    let key: [u8; 32] = bytes.try_into().ok()?;
    Some(PushDevice {
        id: d.id.clone(),
        token: d.apns_token.clone(),
        env: d.apns_env.clone(),
        platform: d.push_platform.clone(),
        key,
        push_waiting: d.push_waiting,
        push_done: d.push_done,
        push_error: d.push_error,
        push_automation_started: d.push_automation_started,
        push_automation_done: d.push_automation_done,
        push_automation_error: d.push_automation_error,
        push_weekly_recap: d.push_weekly_recap,
        push_ci: d.push_ci,
        push_disk: d.push_disk,
        push_generate: d.push_generate,
        push_signin: d.push_signin,
        push_share: d.push_share,
        push_count: d.push_count,
        projects: d.push_projects.clone(),
    })
}

/// Whether a device is in this flavor's push scope. `paired_server_id` is the id
/// of the instance that paired the device; None/empty (legacy, pre-scoping) counts
/// as prod. So the dev instance pushes only to devices it paired, and prod pushes
/// to its own plus all legacy devices — no phantom pushes across flavors.
fn device_in_push_scope(paired_server_id: Option<&str>, instance_id: &str, prod_id: &str) -> bool {
    let owner = match paired_server_id {
        Some(id) if !id.is_empty() => id,
        _ => prod_id,
    };
    owner == instance_id
}

/// This flavor's push recipients from the shared devices list: those whose
/// `paired_server_id` scopes to this instance (see `device_in_push_scope`).
fn scoped_devices(cfg: &RemoteConfig) -> Vec<Device> {
    let instance_id = cfg.flavor_server_id();
    let prod_id = cfg.prod_server_id();
    cfg.devices
        .iter()
        .filter(|d| device_in_push_scope(d.paired_server_id.as_deref(), &instance_id, &prod_id))
        .cloned()
        .collect()
}

/// Phones with a live socket, on screen or not.
fn linked_devices(hub: &RemoteHub) -> HashSet<String> {
    hub.inner
        .clients
        .lock()
        .unwrap()
        .values()
        .map(|c| c.device_id.clone())
        .collect()
}

/// Phones whose app is on screen: a live socket, minus those that said they went
/// away — a locked phone keeps its socket for minutes and still needs the alert.
fn on_screen_devices(hub: &RemoteHub) -> HashSet<String> {
    let live: Vec<String> = hub
        .inner
        .clients
        .lock()
        .unwrap()
        .values()
        .map(|c| c.device_id.clone())
        .collect();
    let away = hub.inner.away.lock().unwrap();
    live.into_iter().filter(|id| !away.contains(id)).collect()
}

/// Devices eligible for alerts: a registered token, not on screen, opted in to
/// at least one alert kind, and a valid push key.
fn alert_recipients(devices: &[Device], connected: &HashSet<String>) -> Vec<PushDevice> {
    devices
        .iter()
        .filter(|d| !d.apns_token.is_empty() && !connected.contains(&d.id))
        .filter_map(make_push_device)
        .filter(PushDevice::wants_any_alert)
        .collect()
}

/// How long a Codex Waiting alert is held back before sending, when Codex is
/// configured to route approvals to an auto reviewer. Second line of defense:
/// the PermissionRequest hook itself now skips Waiting for guardian-routed
/// requests (see hooks/codex.rs), but sessions started under older hooks still send
/// them unconditionally.
const CODEX_WAITING_PUSH_GRACE: Duration = Duration::from_secs(30);

/// Whether a status delta is a Codex approval request.
fn is_codex_waiting(key: &str, value: &str) -> bool {
    value == STATUS_WAITING
        && crate::agentkind::AgentKind::of_key(key) == Some(crate::agentkind::AgentKind::Codex)
}

/// Pure: whether Codex's `config.toml` content routes approvals to an auto
/// reviewer rather than the user. Deliberately over-inclusive — the key is
/// matched in any section, since the only cost of a false positive is push
/// latency on an approval the user really does have to answer.
fn approvals_auto_reviewed(content: &str) -> bool {
    content.lines().any(|line| {
        let line = line.trim_start();
        if line.starts_with('#') {
            return false;
        }
        line.strip_prefix("approvals_reviewer")
            .and_then(|rest| rest.trim_start().strip_prefix('='))
            .is_some_and(|value| {
                value.contains("auto_review") || value.contains("guardian_subagent")
            })
    })
}

fn codex_auto_review_enabled() -> bool {
    let Some(home) = crate::agentdirs::codex_home() else {
        return false;
    };
    std::fs::read_to_string(home.join("config.toml"))
        .map(|c| approvals_auto_reviewed(&c))
        .unwrap_or(false)
}

/// Whether a deferred alert is still worth sending: the pane must still be
/// Waiting on the same entry. Timestamp equality matters — a Waiting → Running →
/// Waiting round trip schedules its own timer, and the stale one must not fire.
fn still_waiting(entries: &[StatusEntry], key: &str, ts: i64) -> bool {
    entries
        .iter()
        .any(|e| e.key == key && e.value == STATUS_WAITING && e.timestamp == ts)
}

/// The relay POST body for one sealed push to `dev`: an alert (with the
/// notification's `collapse_id`) or, when `background`, a silent withdrawal. An
/// APNs device names its environment, as every body always has; an FCM device
/// names its platform instead and has no environment.
fn relay_body(
    dev: &PushDevice,
    blob: String,
    collapse_id: Option<&str>,
    background: bool,
) -> String {
    let mut body = relay_envelope(dev, blob);
    if let Some(id) = collapse_id {
        body["collapseId"] = json!(id);
    }
    if background {
        body["type"] = json!("background");
    }
    body.to_string()
}

/// Where a sealed push goes: the device's token, with its APNs environment or,
/// on FCM, its platform.
fn relay_envelope(dev: &PushDevice, blob: String) -> Value {
    let mut body = json!({ "token": dev.token, "blob": blob });
    if dev.platform == PUSH_PLATFORM_FCM {
        body["platform"] = json!(PUSH_PLATFORM_FCM);
    } else {
        body["env"] = json!(dev.env);
    }
    body
}

/// Seal and POST one alert per (device, wanted job). A 410 from the relay retires
/// the device token, so the rest of that device's jobs are skipped.
#[allow(clippy::too_many_arguments)]
fn send_alert_pushes(
    client: &reqwest::blocking::Client,
    relay: &str,
    hub: &RemoteHub,
    app: &AppHandle,
    server_id: &str,
    project: &str,
    project_label: &str,
    recipients: &[PushDevice],
    jobs: Vec<PushJob>,
) {
    // A permission prompt's alert names what Allow approves and the no that
    // takes words, and a question's its choices, read off the terminal's screen;
    // each answer is offered only when what it answers could be read.
    let prepared: Vec<(PushJob, Value)> = jobs
        .into_iter()
        .filter(|j| recipients.iter().any(|dev| dev.wants_in(project, &j.value)))
        .map(|mut job| {
            let mut detail = push_detail::of(project, &job.key, &job.value, job.turn_start);
            if answer::reads_dialog(&job.actions) {
                let choices = answer::offers_choices(&job.actions);
                let agent = crate::agentkind::AgentKind::of_key(&job.key).map(|k| k.name());
                let read = dialog::for_alert(
                    hub,
                    app,
                    &job.terminal_id,
                    choices,
                    agent,
                    dialog::ALERT_READ,
                );
                job.actions = answer::with_dialog(job.actions, read.as_ref());
                if let Some(read) = read {
                    alerted::note(&job.terminal_id, job.ts, &read);
                    detail["dialog"] = read;
                }
            }
            (job, detail)
        })
        .collect();
    for dev in recipients {
        for (job, _) in prepared
            .iter()
            .filter(|(j, _)| dev.wants_in(project, &j.value))
        {
            hub.inner.withdrawals.alerted(project, &job.key, &dev.id);
        }
    }
    for dev in recipients {
        for (job, detail) in prepared
            .iter()
            .filter(|(j, _)| dev.wants_in(project, &j.value))
        {
            let count = icon_count::of(hub, dev);
            let plaintext = alert_payload(server_id, project, project_label, job, detail, count);
            let Some(blob) = seal_push(&dev.key, plaintext.as_bytes()) else {
                continue;
            };
            let body = relay_body(dev, blob, Some(&job.collapse_id), false);
            if post_push(client, relay, hub, &dev.id, body) {
                break;
            }
        }
    }
}

/// Hold Codex Waiting alerts for `CODEX_WAITING_PUSH_GRACE`, then send only the
/// ones the auto reviewer left unresolved. Recipients are recomputed at fire
/// time, since a phone may have connected or registered during the window.
fn spawn_deferred_codex_pushes(
    hub: &RemoteHub,
    app: &AppHandle,
    project: &str,
    project_label: &str,
    jobs: Vec<PushJob>,
) {
    let hub = hub.clone();
    let app = app.clone();
    let project = project.to_string();
    let project_label = project_label.to_string();
    let store: Arc<StatusStore> = app.state::<Arc<StatusStore>>().inner().clone();
    std::thread::spawn(move || {
        std::thread::sleep(CODEX_WAITING_PUSH_GRACE);
        if !hub.inner.enabled.load(Ordering::Relaxed) || !hub.inner.running.load(Ordering::Relaxed)
        {
            return;
        }
        let entries = store.list(&project);
        let jobs: Vec<PushJob> = jobs
            .into_iter()
            .filter(|job| still_waiting(&entries, &job.key, job.ts))
            .collect();
        if jobs.is_empty() {
            return;
        }

        let connected: HashSet<String> = hub
            .inner
            .clients
            .lock()
            .unwrap()
            .values()
            .map(|c| c.device_id.clone())
            .collect();
        let cfg = load_config();
        let relay = cfg.effective_relay();
        let server_id = cfg.flavor_server_id();
        let recipients: Vec<PushDevice> = alert_recipients(&scoped_devices(&cfg), &connected)
            .into_iter()
            .filter(|device| device.wants_in(&project, STATUS_WAITING))
            .collect();
        if recipients.is_empty() {
            return;
        }

        let Some(client) = relay_client() else {
            return;
        };
        send_alert_pushes(
            client,
            &relay,
            &hub,
            &app,
            &server_id,
            &project,
            &project_label,
            &recipients,
            jobs,
        );
    });
}

/// On an agent status transition, push a notification to every registered
/// device that isn't currently holding a live socket (a live socket means the app
/// is foregrounded and already got the `status-changed` frame). Never blocks the
/// event listener: all the network work runs on a spawned thread.
///
/// Codex Waiting alerts are held for `CODEX_WAITING_PUSH_GRACE` when Codex routes
/// approvals to an auto reviewer: its PermissionRequest hook fires at request
/// time and the payload carries no routing field, so the only way to tell a real
/// approval request from one the reviewer resolves seconds later is to wait and
/// re-check the status.
fn push_notifications(hub: &RemoteHub, app: &AppHandle, project: &str) {
    // Only the instance actually running the remote server can tell which phones
    // hold a live socket; an unbound instance sees an empty client map and would
    // treat every phone as away and push everything. Gate on both flags and
    // behave as if push doesn't exist here. The dedup map is irrelevant while
    // gated — re-pushing the outstanding statuses after a later re-enable is fine.
    if !hub.inner.enabled.load(Ordering::Relaxed) || !hub.inner.running.load(Ordering::Relaxed) {
        return;
    }
    if project.is_empty() {
        return;
    }

    // The project's pushable entries (Waiting/Done/Error), with pane id for label
    // resolution. Non-pushable statuses (Running) never notify.
    let store = app.state::<Arc<StatusStore>>();
    let pushable: Vec<StatusEntry> = store
        .list(project)
        .into_iter()
        .filter(|e| {
            !e.revived
                && matches!(
                    e.value.as_str(),
                    STATUS_WAITING | STATUS_DONE | STATUS_ERROR
                )
        })
        .collect();
    let by_key: HashMap<&str, &StatusEntry> =
        pushable.iter().map(|e| (e.key.as_str(), e)).collect();
    let plain: Vec<(String, String, i64)> = pushable
        .iter()
        .map(|e| (e.key.clone(), e.value.clone(), e.timestamp))
        .collect();

    // Update the dedup map on every event (a transition fact, independent of who's
    // connected): the new/changed entries to alert on, and the keys that vanished
    // and whose delivered notifications now need withdrawing.
    let (deltas, vanished_keys, stopped_waiting) = {
        let mut seen = hub.inner.push_dedup.lock().unwrap();
        let stopped = withdraw::stopped_waiting(&seen, project, &plain);
        alerted::forget_answered(&mut seen, project, &pushable);
        let (deltas, vanished) = dedup_status_pushes(&mut seen, project, &plain);
        (deltas, vanished, stopped)
    };
    let appeared: Vec<String> = deltas.iter().map(|(key, _, _)| key.clone()).collect();
    hub.inner
        .withdrawals
        .appeared(project, &appeared, &linked_devices(hub));
    if deltas.is_empty() && vanished_keys.is_empty() {
        return;
    }

    // Read the Codex config at most once per event, and only when there's a
    // Codex approval to hold back.
    let (deferred_deltas, deltas): (Vec<_>, Vec<_>) = if deltas
        .iter()
        .any(|(key, value, _)| is_codex_waiting(key, value))
        && codex_auto_review_enabled()
    {
        deltas
            .into_iter()
            .partition(|(key, value, _)| is_codex_waiting(key, value))
    } else {
        (Vec::new(), deltas)
    };

    let want_alert = !deltas.is_empty();
    let want_clear = !vanished_keys.is_empty();

    // Alerts skip devices whose app is on screen (it already got the
    // `status-changed` frame); clears don't, since a foregrounded phone's
    // already-delivered notifications still need pruning.
    let connected: HashSet<String> = if want_alert {
        on_screen_devices(hub)
    } else {
        HashSet::new()
    };
    // Read prefs/registrations from disk, not this instance's startup snapshot:
    // the config is rewritten on every pref or registration change (possibly by a
    // second lpm instance), so disk is authoritative at send time. Used locally
    // only — never written back into hub.inner.config — to avoid clobbering a
    // concurrent in-memory registration.
    let cfg = load_config();
    let relay = cfg.effective_relay();
    let server_id = cfg.flavor_server_id();
    let scoped = scoped_devices(&cfg);
    let recipients: Vec<PushDevice> = if want_alert {
        alert_recipients(&scoped, &connected)
            .into_iter()
            .filter(|device| {
                deltas
                    .iter()
                    .any(|(_, value, _)| device.wants_in(project, value))
            })
            .collect()
    } else {
        Vec::new()
    };
    if want_clear {
        withdraw::vanished(hub, project, &vanished_keys, &scoped);
    }
    withdraw::moved_on(hub, project, &stopped_waiting, &scoped, &connected);
    if recipients.is_empty() && deferred_deltas.is_empty() {
        return;
    }

    // Resolve terminal labels best-effort (empty when the pane id is unknown).
    let build_jobs = |deltas: Vec<(String, String, i64)>| -> Vec<PushJob> {
        if deltas.is_empty() {
            return Vec::new();
        }
        let labels = hub.inner.labels.lock().unwrap();
        deltas
            .into_iter()
            .map(|(key, value, ts)| {
                let entry = by_key.get(key.as_str());
                let collapse_id = push_collapse_id(&server_id, project, &key);
                PushJob {
                    terminal: entry
                        .and_then(|e| labels.get(&e.pane_id).cloned())
                        .unwrap_or_default(),
                    terminal_id: entry.map(|e| e.pane_id.clone()).unwrap_or_default(),
                    value,
                    ts,
                    actions: entry.map(|e| answer::actions(e)).unwrap_or_default(),
                    turn_start: entry.map(|e| e.turn_start).unwrap_or_default(),
                    key,
                    collapse_id,
                }
            })
            .collect()
    };
    let jobs = if recipients.is_empty() {
        Vec::new()
    } else {
        build_jobs(deltas)
    };
    let deferred_jobs = build_jobs(deferred_deltas);
    let project_label = if jobs.is_empty() && deferred_jobs.is_empty() {
        String::new()
    } else {
        crate::config::project_display_name(project)
    };
    if !deferred_jobs.is_empty() {
        spawn_deferred_codex_pushes(hub, app, project, &project_label, deferred_jobs);
    }
    if jobs.is_empty() {
        return;
    }

    let (hub, app, project) = (hub.clone(), app.clone(), project.to_string());
    std::thread::spawn(move || {
        let Some(client) = relay_client() else {
            return;
        };

        send_alert_pushes(
            client,
            &relay,
            &hub,
            &app,
            &server_id,
            &project,
            &project_label,
            &recipients,
            jobs,
        );
    });
}

/// What a `job-status` is to a phone. The app passes over a run that has only
/// started, but a phone can ask to hear of it.
fn automation_result(payload: &Value) -> &str {
    if payload.get("started").and_then(Value::as_bool) == Some(true) {
        return "found-work";
    }
    payload
        .get("result")
        .and_then(Value::as_str)
        .unwrap_or_default()
}

/// `ask` is the automation's question when a press or a few words on the
/// notification can answer it (`ask_alert`).
fn push_automation_notification(
    hub: &RemoteHub,
    project: &str,
    job_id: &str,
    label: &str,
    result: &str,
    detail: Option<&str>,
    ask: Option<Value>,
) {
    if !hub.inner.enabled.load(Ordering::Relaxed) || !hub.inner.running.load(Ordering::Relaxed) {
        return;
    }
    if project.is_empty() || job_id.is_empty() {
        return;
    }

    let status = match result {
        "found-work" => "Automation started",
        "pending-window" => "Automation found work — open lpm to start it",
        "completed" => "Automation finished",
        "error" => "Automation failed",
        "timed-out" => "Automation timed out",
        "asked" => "Waiting for your answer",
        _ => return,
    };
    // The phone renders "<name> — <status>", so the run's own verdict rides
    // along on the status half; a bare "finished" says nothing about whether the
    // job did what it was asked.
    let status = match detail {
        Some(d) if !d.is_empty() => format!("{status} · {d}"),
        _ => status.to_string(),
    };
    // Every other surface shows the name the user gave the job; this one used to
    // show the internal id.
    let name = if label.is_empty() { job_id } else { label };

    let connected = on_screen_devices(hub);
    let cfg = load_config();
    let relay = cfg.effective_relay();
    let server_id = cfg.flavor_server_id();
    let recipients: Vec<PushDevice> = alert_recipients(&scoped_devices(&cfg), &connected)
        .into_iter()
        .filter(|device| device.wants_automation_in(project, result))
        .collect();
    if recipients.is_empty() {
        return;
    }

    let key = format!("automation:{job_id}");
    let collapse_id = push_collapse_id(&server_id, project, &key);
    let mut plaintext = automation_alert_payload(
        &server_id,
        project,
        &crate::config::project_display_name(project),
        job_id,
        name,
        &status,
        crate::status::now_millis(),
    );
    let asking = ask.filter(|_| result == "asked");
    if let (Some(ask), Ok(mut asking)) = (asking, serde_json::from_str::<Value>(&plaintext)) {
        asking["ask"] = ask;
        asking["actions"] = json!(["answerJob"]);
        if asking.to_string().len() <= push_fit::PLAINTEXT_BYTES {
            plaintext = asking.to_string();
        }
    }

    send_alerts(hub, relay, recipients, plaintext, collapse_id, None);
}

/// Seals `plaintext` to each recipient and posts it to the relay, off this thread.
/// `about` is the agent's status key it tells of, when it does.
fn send_alerts(
    hub: &RemoteHub,
    relay: String,
    recipients: Vec<PushDevice>,
    plaintext: String,
    collapse_id: String,
    about: Option<withdraw::Key>,
) {
    if let Some((project, key)) = &about {
        for dev in &recipients {
            hub.inner.withdrawals.alerted(project, key, &dev.id);
        }
    }
    let hub = (*hub).clone();
    std::thread::spawn(move || {
        let Some(client) = relay_client() else {
            return;
        };
        for dev in &recipients {
            let Some(blob) = seal_push(&dev.key, plaintext.as_bytes()) else {
                continue;
            };
            let body = relay_body(dev, blob, Some(&collapse_id), false);
            post_push(client, &relay, &hub, &dev.id, body);
        }
    });
}

/// One client for every relay POST, so its connections are reused.
fn relay_client() -> Option<&'static reqwest::blocking::Client> {
    static CLIENT: std::sync::OnceLock<reqwest::blocking::Client> = std::sync::OnceLock::new();
    if let Some(client) = CLIENT.get() {
        return Some(client);
    }
    match reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
    {
        Ok(client) => Some(CLIENT.get_or_init(|| client)),
        Err(e) => {
            eprintln!("warning: push relay client init failed: {e}");
            None
        }
    }
}

enum Delivery {
    Sent,
    /// The relay reported the token dead (HTTP 410 / Unregistered).
    Dead,
    Failed,
}

fn post_relay(client: &reqwest::blocking::Client, relay: &str, body: String) -> Delivery {
    match client
        .post(relay)
        .header("content-type", "application/json")
        .body(body)
        .send()
    {
        Ok(resp) if resp.status().as_u16() == 410 => Delivery::Dead,
        Ok(resp) if resp.status().is_success() => Delivery::Sent,
        Ok(resp) => {
            eprintln!("warning: push relay returned {}", resp.status());
            Delivery::Failed
        }
        Err(e) => {
            eprintln!("warning: push relay POST failed: {e}");
            Delivery::Failed
        }
    }
}

/// POST one sealed push body to the relay. Returns true when the relay reported
/// the device token dead and it was cleared, so the caller stops pushing to that
/// device.
fn post_push(
    client: &reqwest::blocking::Client,
    relay: &str,
    hub: &RemoteHub,
    device_id: &str,
    body: String,
) -> bool {
    let delivery = deliver_push(client, relay, hub, device_id, body);
    matches!(delivery, Delivery::Dead)
}

fn deliver_push(
    client: &reqwest::blocking::Client,
    relay: &str,
    hub: &RemoteHub,
    device_id: &str,
    body: String,
) -> Delivery {
    let delivery = post_relay(client, relay, body);
    if matches!(delivery, Delivery::Dead) {
        clear_push_token(hub, device_id);
    }
    delivery
}

fn install_forwarders(hub: &RemoteHub, app: &AppHandle) {
    tabs::install(hub, app);
    icon_count::install(hub, app);
    reminders::install(hub, app);
    todos::install(hub, app);
    queued::install(hub, app);
    limit_ways::install(app);
    generate::install(hub, app);
    signin::install(hub, app);
    tab_share::install(hub, app);
    conflicts::install(hub, app);
    copy_work::install(hub, app);
    unfinished_sync::install(hub, app);
    let h = hub.clone();
    app.listen("projects-changed", move |_| {
        broadcast(&h, json!({ "t": "projects-changed" }));
    });
    // Folders, order and pins changed on the Mac or another phone.
    let h = hub.clone();
    app.listen("sidebar-changed", move |_| {
        broadcast(&h, json!({ "t": "sidebar-changed" }));
    });
    let h = hub.clone();
    let a = app.clone();
    app.listen("status-changed", move |e| {
        let project = serde_json::from_str::<String>(e.payload()).unwrap_or_default();
        broadcast(&h, json!({ "t": "status-changed", "project": project }));
        push_notifications(&h, &a, &project);
        live::schedule(&h, &a);
    });
    // Agent CLIs write session files through the lpm-memory skill while a phone
    // has the Memory screen open, so the FSEvents watcher's settle-debounced
    // event is forwarded too. The payload is the OWNER folder name, which for a
    // duplicate is its original — the phone matches on either.
    let h = hub.clone();
    app.listen("memory-changed", move |e| {
        let project = serde_json::from_str::<String>(e.payload()).unwrap_or_default();
        broadcast(&h, json!({ "t": "memory-changed", "project": project }));
    });
    // A command saved on the desktop, another phone or a paired Mac: the phone
    // refetches its Commands screen and `/` menu. "" names the global list.
    let h = hub.clone();
    app.listen(crate::lpm_commands_cmds::CHANGED_EVENT, move |e| {
        let project = serde_json::from_str::<String>(e.payload()).unwrap_or_default();
        broadcast(&h, json!({ "t": "lpmCommandsChanged", "project": project }));
    });
    // An MCP server added, changed or switched on the desktop, a phone or a
    // paired Mac: the phone reads its MCP servers screen again.
    let h = hub.clone();
    app.listen(crate::mcp_servers::CHANGED_EVENT, move |e| {
        let project = serde_json::from_str::<String>(e.payload()).unwrap_or_default();
        broadcast(
            &h,
            json!({ "t": crate::remote_mcp_servers::CHANGED_PUSH, "project": project }),
        );
    });
    let a = app.clone();
    app.listen("peer-state-changed", move |_| {
        crate::remote_machines::notify_changed(&a);
    });
    let h = hub.clone();
    app.listen(crate::updateidle::SCHEDULED_EVENT, move |e| {
        let scheduled = serde_json::from_str::<Value>(e.payload()).unwrap_or(Value::Null);
        broadcast(
            &h,
            json!({ "t": "updateScheduled", "scheduled": scheduled }),
        );
    });
    let h = hub.clone();
    app.listen("job-seen", move |_| {
        broadcast(&h, json!({ "t": "jobs-changed" }));
    });
    let h = hub.clone();
    app.listen("job-status", move |event| {
        broadcast(&h, json!({ "t": "jobs-changed" }));
        let Ok(payload) = serde_json::from_str::<Value>(event.payload()) else {
            return;
        };
        let project = payload
            .get("project")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let job_id = payload
            .get("jobId")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let result = automation_result(&payload);
        let label = payload
            .get("label")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let detail = payload.get("detail").and_then(Value::as_str);
        // The job sends its results elsewhere, not to lpm.
        if payload.get("notify").and_then(Value::as_bool) == Some(false) {
            return;
        }
        let ask = payload
            .get("askId")
            .and_then(Value::as_str)
            .and_then(|id| crate::jobs::ask::current(project, job_id, id))
            .and_then(|ask| ask_alert::for_alert(&ask));
        push_automation_notification(&h, project, job_id, label, result, detail, ask);
    });
    // Plan-usage meters change when an agent CLI reports new numbers; the event
    // already carries the whole snapshot, so the phone renders without a round trip.
    let h = hub.clone();
    let a = app.clone();
    app.listen("agent-limits-changed", move |e| {
        // Fires on every agent turn, on the emitting thread — bail before doing
        // any work when no phone is attached.
        if !has_clients(&h) {
            return;
        }
        let snapshot = serde_json::from_str::<Value>(e.payload()).ok();
        let mut frame = limits_payload(&a, snapshot);
        frame["t"] = json!("limits-changed");
        broadcast(&h, frame);
    });
}

// --- crypto / net helpers ----------------------------------------------------

fn gen_token() -> String {
    let mut b = [0u8; 32];
    getrandom::fill(&mut b).expect("csprng");
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(b)
}

fn gen_pairing_code() -> String {
    let mut b = [0u8; 4];
    let _ = getrandom::fill(&mut b);
    let n = u32::from_be_bytes(b);
    format!("{:04X}-{:04X}", (n >> 16) & 0xFFFF, n & 0xFFFF)
}

/// 4 random digits the user reads off the Mac dialog and confirms against the
/// phone's screen. Never sent by the phone — a human compares it, so it only has
/// to be short and unguessable enough for that check.
fn gen_match_code() -> String {
    let mut b = [0u8; 2];
    let _ = getrandom::fill(&mut b);
    format!("{:04}", u16::from_be_bytes(b) % 10000)
}

fn sha256_hex(bytes: &[u8]) -> String {
    hex::encode(Sha256::digest(bytes))
}

/// Length-independent constant-time comparison (both inputs are fixed-shape here).
fn ct_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for i in 0..a.len() {
        diff |= a[i] ^ b[i];
    }
    diff == 0
}

/// This Mac's Tailscale IPv4, if a tailnet interface is up. Advertising it in the
/// pairing QR lets the phone reach this Mac from anywhere it shares the tailnet
/// (cellular, another network), not just the local Wi-Fi.
fn tailscale_ip() -> Option<String> {
    crate::netif::tailscale_ip()
}

/// Addresses to advertise for pairing, most-preferred first: the LAN IP (lowest
/// latency at home) then the Tailscale app's IP (reachable away from home, when
/// the away-from-home toggle is on), then the built-in Tailscale node's IP
/// whenever that node is connected. The phone probes them and keeps whichever
/// it can reach.
fn candidate_hosts(include_tailscale: bool) -> Vec<String> {
    let mut hosts = Vec::new();
    if let Some(ip) = crate::netif::lan_ip() {
        hosts.push(ip);
    }
    let system = if include_tailscale {
        tailscale_ip()
    } else {
        None
    };
    for ip in [system, crate::tailnet::ip()].into_iter().flatten() {
        if !hosts.contains(&ip) {
            hosts.push(ip);
        }
    }
    if hosts.is_empty() {
        hosts.push("127.0.0.1".to_string());
    }
    hosts
}

/// Hosts advertised to a phone over a live session (the `ready` and `paired`
/// frames), so a changed LAN or Tailscale address reaches phones long after the
/// pairing QR — previously the only carrier — was scanned. The loopback
/// fallback is meaningless off this Mac, so it is dropped here; callers omit
/// the field entirely when nothing usable remains.
fn advertised_hosts(hub: &RemoteHub) -> Vec<String> {
    let tailscale = hub.inner.config.lock().unwrap().tailscale;
    candidate_hosts(tailscale)
        .into_iter()
        .filter(|h| h != "127.0.0.1")
        .collect()
}

/// Attach the optional `hosts` field to a server->phone frame. Old apps ignore
/// unknown fields, so this is backwards compatible.
/// `frame` (a `paired` or `ready`) with what every phone learns on connecting:
/// this computer, what it offers, and the addresses that reach it.
fn hello(hub: &RemoteHub, mut frame: Value) -> Value {
    frame["serverId"] = json!(hub.server_id());
    frame["serverName"] = json!(server_name());
    frame["platform"] = json!(crate::peer::platform_id());
    frame["features"] = json!(phone_features());
    frame["launcher"] = crate::linkhelper_agent::advertised();
    with_hosts(hub, crate::remote_update::with_build(frame))
}

fn with_hosts(hub: &RemoteHub, mut frame: Value) -> Value {
    let hosts = advertised_hosts(hub);
    if !hosts.is_empty() {
        frame["hosts"] = json!(hosts);
    }
    frame
}

pub(crate) fn qr_svg(payload: &str, size: u32, ec: qrcode::EcLevel) -> Option<String> {
    let code = qrcode::QrCode::with_error_correction_level(payload.as_bytes(), ec).ok()?;
    Some(
        code.render::<qrcode::render::svg::Color>()
            .min_dimensions(size, size)
            .quiet_zone(true)
            .build(),
    )
}

pub(crate) fn state_value(hub: &RemoteHub) -> Value {
    let cfg = hub.config();
    // A phone that moved networks can briefly hold two connections; the newest
    // one says how it is connected now.
    let mut live: HashMap<String, (u64, Route)> = HashMap::new();
    for (conn_id, c) in hub.inner.clients.lock().unwrap().iter() {
        if c.relayed {
            continue;
        }
        let newest = live.get(&c.device_id).is_none_or(|(id, _)| *conn_id > *id);
        if newest {
            live.insert(c.device_id.clone(), (*conn_id, c.route));
        }
    }
    let devices: Vec<Value> = cfg
        .devices
        .iter()
        .map(|d| crate::remotepresence::device_json(d, live.get(&d.id).map(|(_, r)| *r)))
        .collect();
    json!({
        "enabled": cfg.enabled,
        "port": effective_port(cfg.port),
        "tailscale": cfg.tailscale,
        "keepAwake": cfg.keep_awake,
        "keepAwakeStatus": crate::keepawake::status(),
        "openFromPhone": crate::linkhelper_agent::state(),
        "running": hub.inner.running.load(Ordering::Relaxed),
        "bindError": hub.bind_error(),
        "configError": hub.config_error(),
        "host": crate::lesson::lan_address().or_else(crate::netif::lan_ip),
        "tailscaleHost": tailscale_ip(),
        "identityRotated": cfg.enabled && crate::remotetls::identity_rotated(),
        // Reading the code loads (or first creates) the certificate, which
        // shouldn't happen just because the pane was opened.
        "identityCode": if cfg.enabled { crate::remotetls::identity_code() } else { String::new() },
        "hasPendingCode": !cfg.pairing_code.is_empty()
            && !pairing_code_expired(cfg.pairing_code_armed_at),
        "devices": devices,
    })
}

// --- frontend commands (the Phone screen) ------------------------------------

/// Async because it reads the settings file (see the note on `remote_set_config`):
/// the pane asks for this on open and on every refresh, and it must report a
/// config that was repaired — or that only a phone has hit — not just what the
/// last save saw.
#[tauri::command(async)]
pub fn remote_state(hub: State<'_, RemoteHub>) -> Value {
    hub.recheck_config();
    state_value(&hub)
}

/// Register the current terminal id -> {label, cli, pinned} mapping (from a
/// project's frontend tab tree) so remote clients show the same names/pins and
/// offer the right slash commands. Labels/pins are upsert-only (dead ids
/// linger harmlessly); the id SET is authoritative per project — it scopes the
/// phone's list to the actual tab tree so orphaned PTYs don't show. An empty push
/// (e.g. a mirror window before it has adopted the tree) is ignored for the set,
/// since a genuinely-empty project simply has no live PTYs to list.
/// Drain the queued phone run-action/new-terminal requests (oldest first).
/// Called by the main window on mount and on each `remote-run-action` wake-up;
/// take-and-clear so a request is executed exactly once.
#[tauri::command]
pub fn remote_take_run_actions(hub: State<'_, RemoteHub>) -> Vec<Value> {
    std::mem::take(&mut *hub.inner.pending_run_actions.lock().unwrap())
}

/// The display name the frontend last reported for a live terminal. Empty pane
/// ids, an unregistered hub, and unknown terminals all read as "no name", since
/// every caller has a workable fallback.
pub fn terminal_label(app: &AppHandle, pane_id: &str) -> Option<String> {
    if pane_id.is_empty() {
        return None;
    }
    let hub = app.try_state::<RemoteHub>()?;
    let label = hub.inner.labels.lock().unwrap().get(pane_id).cloned();
    label.filter(|l| !l.is_empty())
}

/// Every live terminal of `project` as the desktop shows it — what the phone
/// lists, and what a paired Mac opens tabs for. Emitted in the desktop's tab-tree
/// order and scoped to it, so the list matches the desktop tabs (and reordering
/// sticks) and orphaned/leaked PTYs — live sessions no longer in any tree — don't
/// show. Falls back to all live sessions (id order) when the frontend hasn't
/// registered a set yet (older client, or the project's window isn't open).
pub fn project_terminals(app: &AppHandle, hub: &RemoteHub, project: &str) -> Vec<Value> {
    let terms = pty::remote_terminals(&app.state::<pty::PtyState>(), project);
    let terms: Vec<pty::RemoteTerminal> = match hub.inner.tree_ids.lock().unwrap().get(project) {
        Some(order) => {
            let live: HashMap<&str, &pty::RemoteTerminal> =
                terms.iter().map(|t| (t.id.as_str(), t)).collect();
            order
                .iter()
                .filter_map(|id| live.get(id.as_str()).map(|t| (*t).clone()))
                .collect()
        }
        None if tabs::restoring(hub, project) => Vec::new(),
        None => terms,
    };
    // Read before the hub's maps are locked: a stop's offer reads account files.
    let stops: HashMap<String, Value> = terms
        .iter()
        .filter_map(|t| {
            Some((
                t.id.clone(),
                limit_ways::limit_stop(app, hub, project, &t.id)?,
            ))
        })
        .collect();
    // Attach the desktop's tab label to each terminal (falling back to the id
    // when the frontend hasn't registered one, e.g. an unopened project).
    let labels = hub.inner.labels.lock().unwrap();
    let pinned = hub.inner.pinned.lock().unwrap();
    let emojis = hub.inner.emojis.lock().unwrap();
    let clis = hub.inner.clis.lock().unwrap();
    let caps = hub.inner.tab_caps.lock().unwrap();
    let accounts = hub.inner.tab_accounts.lock().unwrap();
    let forks = hub.inner.tab_forks.lock().unwrap();
    let tab_keys = hub.inner.tab_keys.lock().unwrap();
    let tab_actions = hub.inner.tab_actions.lock().unwrap();
    terms
        .iter()
        .map(|t| {
            let mut o = serde_json::to_value(t).unwrap_or_else(|_| json!({}));
            let label = labels.get(&t.id).cloned().unwrap_or_else(|| t.id.clone());
            if let Some(m) = o.as_object_mut() {
                m.insert("label".into(), json!(&label));
                m.insert(
                    "pinned".into(),
                    json!(pinned.get(&t.id).copied().unwrap_or(false)),
                );
                m.insert(
                    "emoji".into(),
                    json!(emojis.get(&t.id).cloned().unwrap_or_default()),
                );
                m.insert(
                    "cli".into(),
                    json!(clis.get(&t.id).cloned().unwrap_or_default()),
                );
                caps.get(&t.id).copied().unwrap_or_default().write(m);
                accounts
                    .get(&t.id)
                    .cloned()
                    .unwrap_or_default()
                    .write(m, t.claude_account.as_deref());
                if clis.get(&t.id).is_some_and(|cli| cli == "codex") {
                    if let Some(account) = &t.codex_account {
                        m.insert("codexAccount".into(), json!(account));
                    }
                }
                if let Some(key) = tab_keys.get(&t.id) {
                    m.insert("tabKey".into(), json!(key));
                }
                if let Some(action) = tab_actions.get(&t.id) {
                    m.insert("action".into(), json!(action));
                }
                if let Some(ran) = crate::termrun::listed(&t.id, &label) {
                    m.insert("ran".into(), ran);
                }
                if let Some(stop) = stops.get(&t.id) {
                    m.insert("limitStop".into(), stop.clone());
                }
                if let Some(marks) = forks.get(&t.id) {
                    m.insert("forks".into(), marks.clone());
                }
            }
            o
        })
        .collect()
}

#[tauri::command]
pub fn list_project_terminals(
    app: AppHandle,
    hub: State<'_, RemoteHub>,
    project_name: String,
    with_tabs: Option<bool>,
) -> Value {
    project_listing(&app, &hub, &project_name, with_tabs.unwrap_or(false))
}

/// What a paired Mac lists for a project. With `with_tabs`, also the ids of every
/// tab the desktop has open for it, finished ones included, so the Mac can drop a
/// tab that was closed here and keep one whose program just ended. `tabs` is null
/// until the desktop has reported them, and `run` changes with every app start:
/// terminals don't outlive one, and the Mac keeps their tabs rather than take
/// them for closed. Each terminal also names its agent's conversation
/// (`agentSession`), when its tab has one. A Mac that predates this asks for the
/// plain array, and a host that predates it answers with one.
pub fn project_listing(app: &AppHandle, hub: &RemoteHub, project: &str, with_tabs: bool) -> Value {
    static RUN: std::sync::OnceLock<String> = std::sync::OnceLock::new();
    let mut terminals = project_terminals(app, hub, project);
    if !with_tabs {
        return Value::Array(terminals);
    }
    tabs::with_agent_sessions(hub, &mut terminals);
    let tabs = hub.inner.tree_ids.lock().unwrap().get(project).cloned();
    let run = RUN.get_or_init(|| uuid::Uuid::new_v4().to_string());
    // `follow`: this host restores the tabs a Mac opened here, takes that Mac's
    // renames and reorders (terminal_tab_op), and says when any of it changes —
    // so the Mac shows its names and order rather than keeping its own.
    json!({ "terminals": terminals, "tabs": tabs, "run": run, "follow": true })
}

/// Tells paired Macs a project's set of tabs changed, so one showing it picks
/// up a terminal opened here.
pub const TERMINALS_CHANGED_EVENT: &str = "terminals-changed";

#[tauri::command]
pub fn remote_set_terminal_labels(
    app: AppHandle,
    hub: State<'_, RemoteHub>,
    project: String,
    labels: Vec<Value>,
) {
    let mut label_map = hub.inner.labels.lock().unwrap();
    let mut cli_map = hub.inner.clis.lock().unwrap();
    let mut pin_map = hub.inner.pinned.lock().unwrap();
    let mut emoji_map = hub.inner.emojis.lock().unwrap();
    let mut session_map = hub.inner.agent_sessions.lock().unwrap();
    let mut caps_map = hub.inner.tab_caps.lock().unwrap();
    let mut account_map = hub.inner.tab_accounts.lock().unwrap();
    let mut fork_map = hub.inner.tab_forks.lock().unwrap();
    let mut ids: Vec<String> = Vec::new();
    for item in &labels {
        let id = item.get("id").and_then(Value::as_str).unwrap_or("");
        if id.is_empty() {
            continue;
        }
        ids.push(id.to_string());
        let label = item.get("label").and_then(Value::as_str).unwrap_or("");
        if !label.is_empty() {
            label_map.insert(id.to_string(), label.to_string());
        }
        tabs::note_agent(&mut cli_map, id, item);
        pin_map.insert(
            id.to_string(),
            item.get("pinned").and_then(Value::as_bool).unwrap_or(false),
        );
        emoji_map.insert(
            id.to_string(),
            item.get("emoji")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string(),
        );
        caps_map.insert(id.to_string(), tab_menu::TabCaps::from_value(item));
        account_map.insert(id.to_string(), tab_account::TabAccount::from_value(item));
        match item
            .get("forks")
            .filter(|marks| marks.as_array().is_some_and(|a| !a.is_empty()))
        {
            Some(marks) => fork_map.insert(id.to_string(), marks.clone()),
            None => fork_map.remove(id),
        };
        if let Some(session) = item.get("agentSession") {
            crate::agent_conversation_fork::note_tab(session);
        }
        match item
            .get("agentSession")
            .and_then(crate::remote_answers::AgentSession::from_value)
        {
            Some(session) => session_map.insert(id.to_string(), session),
            None => session_map.remove(id),
        };
    }
    drop((
        label_map,
        cli_map,
        pin_map,
        emoji_map,
        session_map,
        caps_map,
        account_map,
        fork_map,
    ));
    tabs::note_actions(&hub, &labels);
    crate::remote_agents::note_tabs(&labels);
    if project.is_empty() {
        return;
    }
    let tab_keys: Vec<(String, String)> = labels
        .iter()
        .filter_map(|item| {
            let id = item
                .get("id")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())?;
            let key = item
                .get("historyKey")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())?;
            Some((id.to_string(), key.to_string()))
        })
        .collect();
    hub.inner
        .tab_keys
        .lock()
        .unwrap()
        .extend(tab_keys.iter().cloned());
    if crate::status::saved::attach(&app.state::<Arc<StatusStore>>(), &project, &tab_keys) {
        let _ = app.emit("status-changed", &project);
    }
    if tabs::note_tree(&hub, &project, ids, &labels) {
        let _ = app.emit(TERMINALS_CHANGED_EVENT, &project);
    }
}

/// The desktop composer pushes its active-input text here (debounced) so paired
/// phones mirror it, with the to-do the prompt is, if any.
#[tauri::command]
pub fn remote_set_composer_draft(
    hub: State<'_, RemoteHub>,
    id: String,
    text: String,
    todo: Option<String>,
) {
    if id.is_empty() {
        return;
    }
    drafts::mirror(&hub, &id, &text, Some(&todo.unwrap_or_default()), "mac");
}

/// Async (like every command below that touches the config file) so a save that
/// waits on the other instance's turn never blocks the UI thread.
#[tauri::command(async)]
pub fn remote_set_config(
    app: AppHandle,
    hub: State<'_, RemoteHub>,
    enabled: bool,
    port: u16,
    tailscale: bool,
) -> Result<Value, String> {
    hub.try_update_config(|cfg| {
        cfg.enabled = enabled;
        cfg.port = port_to_store(cfg.port, port, is_dev_instance());
        cfg.tailscale = tailscale;
    })?;
    apply(&hub, &app);
    Ok(state_value(&hub))
}

/// The pane shows, and sends back, the effective port. Sent back unchanged it
/// keeps the configured value, so turning remote control on in a dev build
/// doesn't move the port up by the dev offset each time.
fn port_to_store(configured: u16, requested: u16, dev: bool) -> u16 {
    if requested == effective_port_for(configured, dev) {
        configured
    } else {
        requested
    }
}

/// Arm a fresh single-use pairing code and build the QR payload the phone scans.
/// Split from the command because it needs no `AppHandle`: it is the whole
/// answer a caller wants, and the listener the code is useless without is the
/// command's other half.
pub(crate) fn arm_pairing_payload(hub: &RemoteHub, by_peer: bool) -> Result<Value, String> {
    let code = gen_pairing_code();
    let armed_at = crate::status::now_millis();
    let (tailscale, port) = hub.try_update_config(|cfg| {
        cfg.pairing_code = code.clone();
        cfg.pairing_code_armed_at = armed_at;
        cfg.pairing_code_by_peer = by_peer;
        cfg.enabled = true;
        (cfg.tailscale, effective_port(cfg.port))
    })?;
    let hosts = candidate_hosts(tailscale);
    // Every candidate address as a repeated `h=` param; the phone tries each and
    // keeps the one it can reach (LAN at home, Tailscale away from home).
    let host_params: String = hosts.iter().map(|h| format!("&h={h}")).collect();
    // `f=` is the wss:// leaf-cert fingerprint (lowercase hex sha256 of the DER)
    // so a QR pair can verify the certificate it pins.
    let fingerprint = crate::remotetls::fingerprint();
    let url = format!("lpm://pair?p={port}&c={code}{host_params}&f={fingerprint}");
    Ok(json!({
        "code": code,
        "url": url,
        "svg": qr_svg(&url, 220, qrcode::EcLevel::M),
        "host": hosts[0],
        "hosts": hosts,
        "port": port,
        "fingerprint": fingerprint,
        "serverId": hub.server_id(),
        "expiresAt": armed_at + PAIRING_CODE_TTL.as_millis() as i64,
    }))
}

/// The `serverId` this machine gives phones, or empty when the phone server's
/// state isn't registered (never the case in the running app).
pub(crate) fn phone_server_id(app: &AppHandle) -> String {
    app.try_state::<RemoteHub>()
        .map(|hub| hub.server_id())
        .unwrap_or_default()
}

/// Start (or refresh) a single-use pairing code, auto-enabling the server, and
/// return the QR payload the phone scans.
#[tauri::command(async)]
pub fn remote_start_pairing(app: AppHandle, hub: State<'_, RemoteHub>) -> Result<Value, String> {
    let payload = arm_pairing_payload(&hub, false)?;
    apply(&hub, &app); // ensure the listener is up so the phone can connect
    Ok(payload)
}

/// `remote_start_pairing` asked for by a paired Mac on a phone's behalf: a phone
/// removed here can't use the code (PairFailure::Revoked).
pub(crate) fn start_pairing_for_peer(app: &AppHandle) -> Result<Value, String> {
    let hub = app.state::<RemoteHub>();
    let payload = arm_pairing_payload(&hub, true)?;
    apply(&hub, app);
    Ok(payload)
}

#[tauri::command(async)]
pub fn remote_revoke_device(hub: State<'_, RemoteHub>, id: String) -> Result<Value, String> {
    revoke_device(&hub, &id, true)?;
    Ok(state_value(&hub))
}

/// `block` when the removal is this machine's decision rather than the phone's
/// own: the phone then can't come back through another Mac either.
pub(crate) fn revoke_device(hub: &RemoteHub, id: &str, block: bool) -> Result<(), String> {
    hub.try_update_config(|cfg| {
        if block {
            let phone = cfg
                .devices
                .iter()
                .find(|d| d.id == id)
                .map(|d| d.phone_id.clone());
            cfg.revoke_phone(&phone.unwrap_or_default());
        }
        cfg.devices.retain(|d| d.id != id);
    })?;
    // Drop any live connection for the revoked device: woken, its loop finds
    // the device gone.
    wake_clients(hub, Some(id));
    hub.inner
        .clients
        .lock()
        .unwrap()
        .retain(|_, c| c.device_id != id);
    Ok(())
}

/// A phone removing this machine from its list revokes itself, as Revoke on
/// the Phone screen would, so the record doesn't stay trusted (and pushed to)
/// after the phone dropped its credential. Only the token it revokes can ask:
/// `false` when it doesn't match.
fn unpair_device(hub: &RemoteHub, id: &str, token: &str) -> Result<bool, String> {
    if !check_device(hub, id, token) {
        return Ok(false);
    }
    revoke_device(hub, id, false)?;
    Ok(true)
}

/// Name a phone on this Mac; an empty name goes back to the phone's own.
#[tauri::command(async)]
pub fn remote_rename_device(
    app: AppHandle,
    hub: State<'_, RemoteHub>,
    id: String,
    name: String,
) -> Result<Value, String> {
    hub.try_update_config(|cfg| crate::remotepresence::rename(cfg, &id, &name))?
        .ok_or_else(|| "That device isn't paired any more.".to_string())?;
    let _ = app.emit("remote-devices-changed", ());
    Ok(state_value(&hub))
}

/// Keep this machine awake while remote control or Allow control is on. Saved
/// without restarting the server, so connected phones stay connected. The Phone
/// and Another computer screens both show it, so each hears about a change in
/// the other.
#[tauri::command(async)]
pub fn remote_set_keep_awake(
    app: AppHandle,
    hub: State<'_, RemoteHub>,
    enabled: bool,
) -> Result<Value, String> {
    hub.try_update_config(|cfg| cfg.keep_awake = enabled)?;
    sync_keep_awake(&hub);
    let _ = app.emit("remote-devices-changed", ());
    Ok(state_value(&hub))
}

/// Resolve the pending approve-on-Mac request from the dialog's Allow/Deny.
/// Async so it never runs on (and blocks) the UI thread; the work is just a
/// short lock + channel send that wakes the waiting connection thread.
#[tauri::command(async)]
pub fn remote_respond_pair_request(hub: State<'_, RemoteHub>, request_id: String, allow: bool) {
    hub.respond_pair_request(&request_id, allow);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_hook_that_stopped_a_commit_reaches_the_phone_with_the_projects_folder() {
        let failure = crate::githook::HookFailure {
            hook: "pre-commit".into(),
            summary: None,
            output: "/dev/shop/a.ts".into(),
            changed: vec![],
        };
        let reply = commit_reply(
            "shop",
            "/dev/shop",
            Err(crate::githook::Stopped::Hook(failure)),
        );
        assert_eq!(reply["ok"], json!(false));
        assert_eq!(
            reply["hookFailure"],
            json!({
                "hook": "pre-commit",
                "summary": null,
                "output": "/dev/shop/a.ts",
                "changed": [],
                "root": "/dev/shop",
            })
        );
        assert_eq!(
            commit_reply("shop", "/dev/shop", Ok(())),
            json!({ "t": "gitCommit", "project": "shop", "ok": true })
        );
    }

    #[test]
    fn a_folder_is_the_one_with_the_id_when_two_share_a_name() {
        let groups = [
            json!({ "id": "a", "name": "New Folder" }),
            json!({ "id": "b", "name": "New Folder" }),
        ];
        assert_eq!(group_index(&groups, Some("b"), "New Folder"), Some(1));
        assert_eq!(group_index(&groups, Some("gone"), "New Folder"), None);
        assert_eq!(group_index(&groups, None, "new folder"), Some(0));
    }

    #[test]
    fn phones_get_no_label_images_at_any_depth() {
        let mut project = json!({
            "actions": [{
                "label": "Stars",
                "labelSvg": "<svg/>",
                "children": [{ "label": "Week", "labelSvg": "<svg/>" }],
            }],
        });
        drop_label_svgs(&mut project);
        assert_eq!(
            project,
            json!({ "actions": [{ "label": "Stars", "children": [{ "label": "Week" }] }] })
        );
    }
    use crate::remotestore::{TEST_CONFIG_PATH, TEST_CONFIG_PATH_GUARD};

    /// Points the whole process's `config_path()` at a private temp file, and
    /// serializes with every other test that does — the override is global, so
    /// two of them running at once would let one clear it while the other is
    /// mid-write, and that write would land on the user's real remote.json.
    struct TestConfig {
        _guard: std::sync::MutexGuard<'static, ()>,
        _dir: tempfile::TempDir,
    }

    impl TestConfig {
        fn new() -> Self {
            let guard = TEST_CONFIG_PATH_GUARD
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            let dir = tempfile::tempdir().unwrap();
            *TEST_CONFIG_PATH.lock().unwrap() = Some(dir.path().join("remote.json"));
            Self {
                _guard: guard,
                _dir: dir,
            }
        }
    }

    impl Drop for TestConfig {
        fn drop(&mut self) {
            *TEST_CONFIG_PATH.lock().unwrap() = None;
        }
    }

    /// A hub that has never read the config file — what a second lpm instance
    /// looks like to the one that wrote it last.
    fn fresh_hub() -> RemoteHub {
        RemoteHub::default()
    }

    /// A hub seeded from disk, like a process that just started.
    fn loaded_hub() -> RemoteHub {
        let hub = RemoteHub::default();
        *hub.inner.config.lock().unwrap() = load_config();
        hub
    }

    fn device_ids(hub: &RemoteHub) -> Vec<String> {
        hub.config().devices.iter().map(|d| d.id.clone()).collect()
    }

    /// Arm a pairing code the way `remote_start_pairing` does — with a fresh
    /// timestamp, so the TTL is measured from now.
    fn arm(cfg: &mut RemoteConfig, code: &str) {
        cfg.pairing_code = code.to_string();
        cfg.pairing_code_armed_at = crate::status::now_millis();
    }

    fn attach_client(hub: &RemoteHub, device: &str) -> mpsc::Receiver<String> {
        attach(hub, device, false)
    }

    fn attach(hub: &RemoteHub, device: &str, relayed: bool) -> mpsc::Receiver<String> {
        let (tx, rx) = mpsc::sync_channel::<String>(8);
        hub.inner.clients.lock().unwrap().insert(
            hub.inner.next_id.fetch_add(1, Ordering::SeqCst) + 1,
            Client {
                tx,
                subs: Arc::new(Mutex::new(HashSet::new())),
                device_id: device.to_string(),
                route: Route::Network,
                relayed,
                away: Default::default(),
            },
        );
        rx
    }

    #[test]
    fn a_phone_that_went_away_is_not_on_screen() {
        let hub = RemoteHub::default();
        let _a = attach_client(&hub, "a");
        let _b = attach_client(&hub, "b");
        hub.set_on_screen("b", false);
        assert_eq!(on_screen_devices(&hub), HashSet::from(["a".to_string()]));
        hub.set_on_screen("b", true);
        assert_eq!(on_screen_devices(&hub).len(), 2);
    }

    #[test]
    fn farewell_tells_every_phone_why() {
        let hub = RemoteHub::default();
        hub.inner.enabled.store(true, Ordering::Relaxed);
        let first = attach_client(&hub, "a");
        let second = attach_client(&hub, "b");
        farewell(&hub, "sleep");
        for rx in [first, second] {
            let frame: Value = serde_json::from_str(&rx.try_recv().unwrap()).unwrap();
            assert_eq!(frame["t"], "bye");
            assert_eq!(frame["reason"], "sleep");
            assert!(frame["at"].as_u64().unwrap() > 0);
        }
    }

    #[test]
    fn farewell_is_silent_while_the_server_is_off() {
        let hub = RemoteHub::default();
        let rx = attach_client(&hub, "a");
        farewell(&hub, "quit");
        assert!(rx.try_recv().is_err());
    }

    // A relayed phone came in over a peer link, not this machine's phone server:
    // it hears that the machine is going away, but not that the server was
    // turned off, which doesn't end it.
    #[test]
    fn a_relayed_phone_hears_sleep_but_not_the_server_turning_off() {
        let hub = RemoteHub::default();
        let rx = attach(&hub, "relayed", true);
        farewell(&hub, "off");
        assert!(rx.try_recv().is_err());
        farewell(&hub, "sleep");
        let frame: Value = serde_json::from_str(&rx.try_recv().unwrap()).unwrap();
        assert_eq!(frame["reason"], "sleep");
    }

    // Regression for the non-blocking-accept bug: a socket accepted from a
    // non-blocking listener (as accept_loop uses) inherits O_NONBLOCK on macOS,
    // which makes set_read_timeout a no-op and breaks authenticate's read. The
    // fix is set_nonblocking(false) on the accepted stream; this test reproduces
    // the full accept path and asserts a real WS client still pairs.
    #[test]
    fn pairs_through_nonblocking_listener() {
        let _cfg = TestConfig::new();

        let hub = RemoteHub::default();
        arm(&mut hub.inner.config.lock().unwrap(), "AAAA-BBBB");
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        listener.set_nonblocking(true).unwrap(); // reproduce accept_loop
        let addr = listener.local_addr().unwrap();

        let hub2 = hub.clone();
        let server = std::thread::spawn(move || loop {
            match listener.accept() {
                Ok((stream, _)) => {
                    let _ = stream.set_nonblocking(false); // THE FIX under test
                    let mut ws = accept_ws(stream).expect("server handshake");
                    return authenticate(&mut ws, &hub2);
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(10));
                }
                Err(_) => return FirstFrame::Done(None),
            }
        });

        let tcp = TcpStream::connect(addr).expect("tcp connect");
        let server_name = rustls::pki_types::ServerName::try_from("lpm").unwrap();
        let conn =
            rustls::ClientConnection::new(crate::remotetls::test_client_config(), server_name)
                .expect("client tls session");
        let tls = rustls::StreamOwned::new(conn, tcp);
        let (mut c, _) = tungstenite::client(format!("ws://{addr}/"), tls).expect("client connect");
        c.send(Message::text(
            json!({ "t": "pair", "code": "AAAA-BBBB", "name": "t" }).to_string(),
        ))
        .unwrap();
        let reply = c.read().expect("no reply frame");
        let auth = server.join().unwrap();

        assert!(
            matches!(auth, FirstFrame::Done(Some(_))),
            "authenticate did not pair through a non-blocking listener"
        );
        assert!(
            reply.to_text().unwrap().contains("paired"),
            "expected paired, got: {reply:?}"
        );
    }

    // Transitional plaintext path: the pre-TLS mobile app connects over ws://
    // (no TLS ClientHello) and must still pair through the same acceptor, which
    // sniffs the first byte and takes the plaintext branch. Drop this test when
    // the plaintext branch in accept_ws is removed.
    #[test]
    fn legacy_plaintext_client_still_pairs() {
        let _cfg = TestConfig::new();

        let hub = RemoteHub::default();
        arm(&mut hub.inner.config.lock().unwrap(), "AAAA-BBBB");
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        listener.set_nonblocking(true).unwrap(); // reproduce accept_loop
        let addr = listener.local_addr().unwrap();

        let hub2 = hub.clone();
        let server = std::thread::spawn(move || loop {
            match listener.accept() {
                Ok((stream, _)) => {
                    let _ = stream.set_nonblocking(false);
                    let mut ws = accept_ws(stream).expect("server handshake");
                    return authenticate(&mut ws, &hub2);
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(10));
                }
                Err(_) => return FirstFrame::Done(None),
            }
        });

        let tcp = TcpStream::connect(addr).expect("tcp connect");
        let (mut c, _) = tungstenite::client(format!("ws://{addr}/"), tcp).expect("client connect");
        c.send(Message::text(
            json!({ "t": "pair", "code": "AAAA-BBBB", "name": "t" }).to_string(),
        ))
        .unwrap();
        let reply = c.read().expect("no reply frame");
        let auth = server.join().unwrap();

        assert!(
            matches!(auth, FirstFrame::Done(Some(_))),
            "authenticate did not pair a legacy plaintext client"
        );
        assert!(
            reply.to_text().unwrap().contains("paired"),
            "expected paired, got: {reply:?}"
        );
    }

    /// Drive `authenticate` over a real websocket with one first frame and hand
    /// back the reply the phone would see.
    fn first_frame_reply(hub: &RemoteHub, frame: Value) -> Value {
        first_frame(hub, frame).1
    }

    fn first_frame(hub: &RemoteHub, frame: Value) -> (FirstFrame, Value) {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let hub = hub.clone();
        let server = std::thread::spawn(move || {
            let (stream, _) = listener.accept().unwrap();
            let mut ws = accept_ws(stream).expect("server handshake");
            authenticate(&mut ws, &hub)
        });
        let tcp = TcpStream::connect(addr).expect("tcp connect");
        let (mut c, _) = tungstenite::client(format!("ws://{addr}/"), tcp).expect("client connect");
        c.send(Message::text(frame.to_string())).unwrap();
        let reply = c.read().expect("no reply frame");
        let first = server.join().unwrap();
        (
            first,
            serde_json::from_str(reply.to_text().unwrap()).unwrap(),
        )
    }

    // Answering from a notification opens a connection while the app is away: were
    // it taken for the open app, even briefly, the agent's next alert would be lost.
    #[test]
    fn a_sign_in_says_whether_the_app_is_on_screen() {
        let _cfg = TestConfig::new();
        let hub = loaded_hub();
        let (id, token) = mint_device_persisted(&hub, "phone", None, "").expect("mint");
        let auth = json!({ "t": "auth", "deviceId": id, "token": token });
        let mut away = auth.clone();
        away["active"] = json!(false);
        for (frame, on_screen) in [(auth, true), (away, false)] {
            let (first, _) = first_frame(&hub, frame);
            let FirstFrame::Done(Some(outcome)) = first else {
                panic!("the phone is signed in");
            };
            assert_eq!(outcome.into_device(), (id.clone(), on_screen));
        }
    }

    #[test]
    fn a_first_message_too_long_to_be_a_sign_in_is_dropped() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let client = std::thread::spawn(move || {
            let tcp = TcpStream::connect(addr).unwrap();
            let (mut c, _) = tungstenite::client(format!("ws://{addr}/"), tcp).unwrap();
            let _ = c.send(Message::text(
                json!({ "t": "auth", "pad": "x".repeat(crate::wslimit::SIGN_IN_MESSAGE) })
                    .to_string(),
            ));
        });
        let mut ws = accept_ws(listener.accept().unwrap().0).expect("server handshake");
        assert!(matches!(ws.read(), Err(WsError::Capacity(_))));
        client.join().unwrap();
    }

    // A phone can now be driving a headless Linux host rather than a Mac, and the
    // two differ in what they can offer it — so every frame that hands over an
    // identity says which kind of machine it came from.
    #[test]
    fn paired_and_ready_say_which_platform_answered() {
        let _cfg = TestConfig::new();
        let hub = RemoteHub::default();
        arm(&mut hub.inner.config.lock().unwrap(), "AAAA-BBBB");

        let paired = first_frame_reply(
            &hub,
            json!({ "t": "pair", "code": "AAAA-BBBB", "name": "iPhone" }),
        );
        assert_eq!(paired.get("t").and_then(Value::as_str), Some("paired"));
        assert_eq!(
            paired.get("platform").and_then(Value::as_str),
            Some(std::env::consts::OS),
            "paired must name the platform: {paired}"
        );

        let ready = first_frame_reply(
            &hub,
            json!({ "t": "auth", "deviceId": paired["deviceId"], "token": paired["token"] }),
        );
        assert_eq!(
            ready.get("t").and_then(Value::as_str),
            Some("ready"),
            "{ready}"
        );
        assert_eq!(
            ready.get("platform").and_then(Value::as_str),
            Some(std::env::consts::OS),
            "ready must name the platform too — a phone that resumes never sees `paired`: {ready}"
        );
    }

    // A phone that removes this machine takes its record with it, but only with its
    // own token: a wrong one changes nothing, and the right one leaves the other
    // phones paired.
    #[test]
    fn a_phone_unpairs_itself_with_its_own_token_only() {
        let _cfg = TestConfig::new();
        let hub = loaded_hub();
        let (id, token) = mint_device_persisted(&hub, "phone", None, "").expect("mint");
        let (other, _) = mint_device_persisted(&hub, "other", None, "").expect("mint");

        let refused = first_frame_reply(
            &hub,
            json!({ "t": "unpair", "deviceId": id, "token": "not-the-token" }),
        );
        assert_eq!(
            refused.get("error").and_then(Value::as_str),
            Some("unauthorized")
        );
        assert_eq!(device_ids(&hub), vec![id.clone(), other.clone()]);

        let done = first_frame_reply(
            &hub,
            json!({ "t": "unpair", "deviceId": id, "token": token }),
        );
        assert_eq!(
            done.get("t").and_then(Value::as_str),
            Some("unpaired"),
            "{done}"
        );
        assert_eq!(device_ids(&hub), vec![other]);
        assert_eq!(load_config().devices.len(), 1, "the removal is saved");

        let after = first_frame_reply(&hub, json!({ "t": "auth", "deviceId": id, "token": token }));
        assert_eq!(
            after.get("error").and_then(Value::as_str),
            Some("unauthorized")
        );
    }

    // Nobody is at a headless host to tap Allow, so the request is refused on the
    // spot. Waiting out the approval window instead would leave the phone showing
    // a match code for 30 seconds against a dialog that does not exist.
    #[test]
    fn a_machine_that_cannot_ask_declines_pair_requests_at_once() {
        assert!(pair_request_refusal(true).is_none(), "a Mac still asks");

        let frame = pair_request_refusal(false).expect("a headless host must refuse");
        assert_eq!(frame.get("t").and_then(Value::as_str), Some("pairDenied"));
        assert_eq!(
            frame.get("reason").and_then(Value::as_str),
            Some("declined"),
            "a phone that predates the message still has to read this as terminal"
        );
        let message = frame
            .get("message")
            .and_then(Value::as_str)
            .unwrap_or_default();
        assert!(
            message.contains("pairing code"),
            "the refusal has to point at the way that does work: {message}"
        );
    }

    #[test]
    fn only_a_headless_host_refuses_the_approval_dialog() {
        assert_eq!(
            pair_requests_supported(),
            cfg!(target_os = "macos") || !crate::sys::headless()
        );
        #[cfg(target_os = "macos")]
        assert!(pair_requests_supported());
    }

    // The user-visible bug this whole store exists for: the release app and a
    // `tauri dev` build share remote.json, and a pairing on one used to be erased
    // by the next write from the other — after which the phone's `auth` was
    // refused and only re-pairing got it back.
    #[test]
    fn pairing_keeps_a_device_another_instance_added() {
        let _cfg = TestConfig::new();
        let ours = loaded_hub();
        ours.update_config(|c| arm(c, "AAAA-BBBB"));

        // A second instance, started from the same file, pairs a phone.
        let theirs = loaded_hub();
        let (their_id, their_token) =
            mint_device_persisted(&theirs, "their-phone", None, "").expect("mint");

        // We pair another phone from our now-stale snapshot.
        let (our_id, our_token) =
            pair_device(&ours, "AAAA-BBBB", "our-phone", None, "").expect("pair");

        assert!(
            check_device(&ours, &their_id, &their_token),
            "their phone survived our write"
        );
        assert!(check_device(&ours, &our_id, &our_token));
        let on_disk: Vec<String> = load_config().devices.iter().map(|d| d.id.clone()).collect();
        assert_eq!(on_disk, [their_id, our_id]);
    }

    // Settings are this process's own, but a device the other instance revoked
    // and a pairing code it consumed must not come back when we save settings.
    #[test]
    fn settings_save_does_not_resurrect_revoked_devices_or_codes() {
        let _cfg = TestConfig::new();
        let ours = loaded_hub();
        ours.update_config(|c| arm(c, "AAAA-BBBB"));
        let (id, token) = mint_device_persisted(&ours, "phone", None, "").expect("mint");

        // The other instance revokes it and burns the code.
        let theirs = loaded_hub();
        theirs.update_config(|c| {
            c.devices.retain(|d| d.id != id);
            c.pairing_code.clear();
        });

        ours.update_config(|c| {
            c.enabled = true;
            c.port = 9100;
        });

        let disk = load_config();
        assert!(disk.devices.is_empty(), "revoked device stays revoked");
        assert!(disk.pairing_code.is_empty(), "consumed code stays consumed");
        assert!(disk.enabled);
        assert_eq!(disk.port, 9100);
        assert!(!check_device(&ours, &id, &token));
    }

    // A re-pair names the record it supersedes, so the phone ends up with exactly
    // one credential on the Mac instead of leaving its predecessor authorized.
    #[test]
    fn re_pairing_drops_only_the_replaced_record() {
        let _cfg = TestConfig::new();
        let hub = loaded_hub();
        hub.update_config(|c| arm(c, "AAAA-BBBB"));
        let (first, first_token) = pair_device(&hub, "AAAA-BBBB", "phone", None, "").expect("pair");
        let (other, other_token) =
            mint_device_persisted(&hub, "another-phone", None, "").expect("mint");

        hub.update_config(|c| arm(c, "CCCC-DDDD"));
        let (second, second_token) =
            pair_device(&hub, "CCCC-DDDD", "phone", Some(first.clone()), "").expect("re-pair");

        assert!(
            !check_device(&hub, &first, &first_token),
            "superseded token is dead"
        );
        assert!(check_device(&hub, &second, &second_token));
        assert!(
            check_device(&hub, &other, &other_token),
            "other phones untouched"
        );
        assert_eq!(device_ids(&hub), [other, second]);
    }

    // A phone that never heard it was paired sends its code again. It gets a new
    // credential in place of the lost one; nobody else can use the code.
    #[test]
    fn a_phone_that_missed_the_answer_can_send_its_code_again() {
        let _cfg = TestConfig::new();
        let hub = loaded_hub();
        hub.update_config(|c| arm(c, "AAAA-BBBB"));
        let (lost, lost_token) =
            pair_device(&hub, "AAAA-BBBB", "phone", None, "phone-1").expect("pair");

        for other in ["phone-2", ""] {
            let why = pair_device(&hub, "AAAA-BBBB", "other", None, other).expect_err("refused");
            assert_eq!(why, PairFailure::Rejected);
        }

        let (id, token) =
            pair_device(&hub, "AAAA-BBBB", "phone", None, "phone-1").expect("paired again");
        assert!(check_device(&hub, &id, &token));
        assert!(!check_device(&hub, &lost, &lost_token));
        assert_eq!(device_ids(&hub), [id.clone()]);

        revoke_device(&hub, &id, true).expect("revoke");
        let why = pair_device(&hub, "AAAA-BBBB", "phone", None, "phone-1").expect_err("refused");
        assert_eq!(why, PairFailure::Rejected);
    }

    // Removed here, a phone can't come back on a code another Mac asked for on
    // its behalf; a code armed here lets it back in, and the removal goes.
    #[test]
    fn a_removed_phone_comes_back_only_by_pairing_here() {
        let _cfg = TestConfig::new();
        let hub = loaded_hub();
        hub.update_config(|c| arm(c, "AAAA-BBBB"));
        let (id, _) = pair_device(&hub, "AAAA-BBBB", "phone", None, "phone-1").expect("pair");
        revoke_device(&hub, &id, true).expect("revoke");
        assert!(hub.phone_revoked("phone-1"));

        hub.update_config(|c| {
            arm(c, "CCCC-DDDD");
            c.pairing_code_by_peer = true;
        });
        let why = pair_device(&hub, "CCCC-DDDD", "phone", None, "phone-1").expect_err("refused");
        assert_eq!(why, PairFailure::Revoked);
        assert!(load_config().pairing_code.is_empty(), "the code is spent");

        hub.update_config(|c| arm(c, "EEEE-FFFF"));
        pair_device(&hub, "EEEE-FFFF", "phone", None, "phone-1").expect("paired here");
        assert!(!hub.phone_revoked("phone-1"));
    }

    fn refusal(hub: &RemoteHub, id: &str, phone_id: &str) -> String {
        let v: Value = serde_json::from_str(&auth_refusal(hub, id, phone_id)).unwrap();
        v["error"].as_str().unwrap_or_default().to_string()
    }

    // Removed here, the phone hears so on its next sign-in and drops this Mac
    // from its own list, instead of offering to pair a Mac that turned it away.
    #[test]
    fn a_phone_removed_here_hears_it_was_revoked() {
        let _cfg = TestConfig::new();
        let hub = loaded_hub();
        hub.update_config(|c| arm(c, "AAAA-BBBB"));
        let (id, _) = pair_device(&hub, "AAAA-BBBB", "phone", None, "phone-1").expect("pair");
        revoke_device(&hub, &id, true).expect("revoke");
        assert_eq!(refusal(&hub, &id, "phone-1"), "revoked");
        // Only a phone this Mac removed: a phone that sent no id, or another one
        // holding a dead credential, is still just not recognized.
        assert_eq!(refusal(&hub, &id, ""), "unauthorized");
        assert_eq!(refusal(&hub, "other", "phone-2"), "unauthorized");
    }

    #[test]
    fn a_phone_that_removed_this_mac_is_only_unrecognized() {
        let _cfg = TestConfig::new();
        let hub = loaded_hub();
        hub.update_config(|c| arm(c, "AAAA-BBBB"));
        let (id, token) = pair_device(&hub, "AAAA-BBBB", "phone", None, "phone-1").expect("pair");
        assert!(unpair_device(&hub, &id, &token).expect("unpair"));
        assert_eq!(refusal(&hub, &id, "phone-1"), "unauthorized");
    }

    // A phone dropping this Mac from its own list isn't barred from coming back.
    #[test]
    fn a_phone_removing_itself_is_not_a_removal() {
        let _cfg = TestConfig::new();
        let hub = loaded_hub();
        hub.update_config(|c| arm(c, "AAAA-BBBB"));
        let (id, token) = pair_device(&hub, "AAAA-BBBB", "phone", None, "phone-1").expect("pair");
        assert!(unpair_device(&hub, &id, &token).expect("unpair"));
        assert!(!hub.phone_revoked("phone-1"));
    }

    #[test]
    fn a_phone_paired_before_it_sent_an_id_gets_one_on_its_next_connect() {
        let _cfg = TestConfig::new();
        let hub = loaded_hub();
        let (id, _) = mint_device_persisted(&hub, "phone", None, "").expect("mint");
        hub.note_phone_id(&id, "phone-1");
        assert_eq!(load_config().devices[0].phone_id, "phone-1");
    }

    // Older phones send no `replaces`, and a phone naming a record this Mac
    // doesn't have (already revoked here) must simply pair.
    #[test]
    fn absent_or_unknown_replaces_removes_nothing() {
        let _cfg = TestConfig::new();
        let hub = loaded_hub();
        let (first, first_token) = mint_device_persisted(&hub, "phone", None, "").expect("mint");
        let (second, _) = mint_device_persisted(&hub, "phone", None, "").expect("mint");
        let (third, _) =
            mint_device_persisted(&hub, "phone", Some("no-such-device".into()), "").expect("mint");

        assert_eq!(device_ids(&hub), [first.clone(), second, third]);
        assert!(check_device(&hub, &first, &first_token));
    }

    // Self-healing auth: a long-running instance re-reads the shared device list
    // before it judges an `auth` frame, so it honours the other instance's
    // pairings — and its revocations.
    #[test]
    fn refresh_devices_follows_another_instance() {
        let _cfg = TestConfig::new();
        let theirs = loaded_hub();
        let ours = fresh_hub();
        ours.update_config(|c| {
            c.enabled = true;
            c.port = 9100;
        });

        let (id, token) = mint_device_persisted(&theirs, "phone", None, "").expect("mint");
        assert!(!check_device(&ours, &id, &token), "not in our snapshot yet");

        ours.refresh_devices();
        assert!(check_device(&ours, &id, &token));

        theirs.update_config(|c| c.devices.clear());
        *ours.inner.last_device_refresh.lock().unwrap() = None; // bypass the throttle
        ours.refresh_devices();
        assert!(
            !check_device(&ours, &id, &token),
            "a revocation propagates too"
        );

        let cfg = ours.config();
        assert!(cfg.enabled, "settings are still ours");
        assert_eq!(cfg.port, 9100);
    }

    // Driven off an injected clock, not wall-clock: a test that stamps "now" and
    // races the real 1s gap flips under a loaded parallel test run.
    #[test]
    fn refresh_devices_is_throttled() {
        let _cfg = TestConfig::new();
        let theirs = loaded_hub();
        let ours = fresh_hub();
        let start = Instant::now();
        assert!(ours.refresh_devices_as_of(start), "the first read happens");

        let (id, token) = mint_device_persisted(&theirs, "phone", None, "").expect("mint");
        assert!(
            !ours.refresh_devices_as_of(start + DEVICE_REFRESH_GAP / 2),
            "a refresh inside the gap is skipped"
        );
        assert!(!check_device(&ours, &id, &token));

        assert!(ours.refresh_devices_as_of(start + DEVICE_REFRESH_GAP));
        assert!(check_device(&ours, &id, &token));
    }

    // One unreadable moment must not turn phones away for the rest of the second:
    // an `auth` that a working read would have accepted would be told to pair
    // again. A retry is still floored, though — this runs before any
    // authentication, so a permanently damaged file must not let every inbound
    // frame re-read it.
    #[test]
    fn a_failed_refresh_retries_soon_but_not_freely() {
        let _cfg = TestConfig::new();
        let ours = fresh_hub();
        let path = crate::remotestore::config_path();
        std::fs::write(&path, b"{ not json").unwrap();

        let at = Instant::now();
        assert!(!ours.refresh_devices_as_of(at), "nothing was read");

        let cfg = RemoteConfig {
            devices: vec![Device {
                id: "d1".into(),
                token_hash: sha256_hex(b"tok"),
                ..Default::default()
            }],
            ..Default::default()
        };
        std::fs::write(&path, serde_json::to_vec(&cfg).unwrap()).unwrap();

        // Readable again, so only the floor can hold this one back.
        assert!(
            !ours.refresh_devices_as_of(at + DEVICE_REFRESH_FLOOR / 2),
            "a retry inside the floor is skipped"
        );
        assert!(!check_device(&ours, "d1", "tok"));

        assert!(DEVICE_REFRESH_FLOOR < DEVICE_REFRESH_GAP);
        assert!(
            ours.refresh_devices_as_of(at + DEVICE_REFRESH_FLOOR),
            "the next connection still gets a read, well inside the 1s gap"
        );
        assert!(check_device(&ours, "d1", "tok"));
    }

    // An established session's slow refresh: a phone that is connected but idle
    // never re-authenticates, so this is the only thing that ends its session when
    // the device is revoked in the other instance.
    #[test]
    fn the_live_refresh_adopts_a_revoke() {
        let _cfg = TestConfig::new();
        let theirs = loaded_hub();
        let ours = fresh_hub();
        let (id, _) = mint_device_persisted(&theirs, "phone", None, "").expect("mint");

        let at = Instant::now();
        assert!(live_refresh(&ours, at));
        assert!(ours.device_exists(&id), "the session is authorized");

        theirs.update_config(|c| c.devices.clear());
        assert!(
            !ours.refresh_devices_within(
                LIVE_REFRESH_GAP,
                at + LIVE_REFRESH_GAP / 2,
                RefreshWait::Skip
            ),
            "an idle connection re-reads slowly"
        );
        assert!(ours.device_exists(&id));

        assert!(live_refresh(&ours, at + LIVE_REFRESH_GAP));
        assert!(
            !ours.device_exists(&id),
            "the revoke reaches the live session"
        );
    }

    /// The live refresh, retried past a store another test's save happens to
    /// hold: "busy" is a legitimate answer on that path, not a failed read.
    fn live_refresh(hub: &RemoteHub, at: Instant) -> bool {
        (0..100).any(|_| {
            let read = hub.refresh_devices_within(LIVE_REFRESH_GAP, at, RefreshWait::Skip);
            if !read {
                std::thread::sleep(Duration::from_millis(2));
            }
            read
        })
    }

    // The live refresh runs at the top of the connection loop, ahead of the drain
    // of a phone's outbound queue, so a second instance mid-save must cost it
    // nothing: waiting out that save would stall terminal output and overflow the
    // queue, which costs the phone frames.
    #[test]
    fn the_live_refresh_gives_up_on_a_busy_store() {
        let _cfg = TestConfig::new();
        let theirs = loaded_hub();
        let ours = fresh_hub();
        let (id, _) = mint_device_persisted(&theirs, "phone", None, "").expect("mint");

        let at = Instant::now();
        let held = crate::remotestore::hold_store_for_test();
        let started = Instant::now();
        let read = ours.refresh_devices_within(LIVE_REFRESH_GAP, at, RefreshWait::Skip);
        let waited = started.elapsed();
        drop(held);

        assert!(!read, "it reports that it read nothing");
        assert!(
            waited < Duration::from_millis(100),
            "it came back instead of waiting: {waited:?}"
        );
        assert!(!ours.device_exists(&id), "the file was never touched");
        assert!(
            ours.inner.last_device_refresh.lock().unwrap().is_none(),
            "and no window was spent, so the next pass tries again"
        );
        assert!(
            ours.inner.last_failed_refresh.lock().unwrap().is_none(),
            "a busy store is not a failed read"
        );
        assert!(live_refresh(&ours, at), "the retry does happen");
        assert!(ours.device_exists(&id));
    }

    // A damaged file freezes every save — the toggle snaps back, pairing returns
    // nothing — and the file is deliberately left alone, so the pane is the only
    // place the user can find out why.
    #[test]
    fn a_damaged_config_is_reported_until_it_is_replaced() {
        let _cfg = TestConfig::new();
        let hub = fresh_hub();
        let path = crate::remotestore::config_path();
        std::fs::write(&path, b"{ not json").unwrap();

        assert_eq!(state_value(&hub)["configError"], Value::Null);
        assert!(
            hub.update_config(|c| c.enabled = true).is_none(),
            "nothing was saved"
        );

        let reported = state_value(&hub)["configError"]
            .as_str()
            .expect("the pane is told")
            .to_string();
        assert!(reported.contains("remote.json"), "{reported}");
        assert!(reported.contains("pairing is paused"), "{reported}");
        assert_eq!(
            std::fs::read(&path).unwrap(),
            b"{ not json",
            "and the file is still there to recover"
        );

        std::fs::remove_file(&path).unwrap();
        assert!(hub.update_config(|c| c.enabled = true).is_some());
        assert_eq!(
            state_value(&hub)["configError"],
            Value::Null,
            "a save that works clears it"
        );
    }

    // Startup's own read, before the user touches anything: the pane must open
    // already explaining a config that can't be used.
    #[test]
    fn startup_reports_a_damaged_config() {
        let _cfg = TestConfig::new();
        std::fs::write(crate::remotestore::config_path(), b"{ not json").unwrap();
        let hub = fresh_hub();

        assert!(hub.note_store(config_status()).is_err());

        assert!(state_value(&hub)["configError"].is_string());
    }

    // The pane re-reads the file whenever it asks for state, so it stops warning
    // about a config the user has since replaced, and starts warning about one
    // only a phone has run into while the pane sat open.
    #[test]
    fn asking_for_state_re_reads_the_config() {
        let _cfg = TestConfig::new();
        let hub = fresh_hub();
        let path = crate::remotestore::config_path();

        std::fs::write(&path, b"{ not json").unwrap();
        hub.recheck_config();
        assert!(
            state_value(&hub)["configError"].is_string(),
            "an open pane finds out without a save of its own"
        );

        std::fs::remove_file(&path).unwrap();
        hub.recheck_config();
        assert_eq!(
            state_value(&hub)["configError"],
            Value::Null,
            "and the warning goes as soon as the file is replaced"
        );
    }

    // A phone whose credential could not be saved must not be told its code was
    // wrong: it would loop through Pair Again with a good code forever, and only
    // the desktop banner would say why.
    #[test]
    fn a_pairing_that_cannot_be_saved_is_not_a_rejection() {
        let _cfg = TestConfig::new();
        let hub = loaded_hub();
        hub.update_config(|c| arm(c, "AAAA-BBBB"));
        std::fs::write(crate::remotestore::config_path(), b"{ not json").unwrap();

        let why = pair_device(&hub, "AAAA-BBBB", "phone", None, "").expect_err("no credential");

        assert_eq!(why, PairFailure::Unavailable);
        assert_eq!(why.wire_error(), "pairing unavailable");
        assert_ne!(why.wire_error(), PairFailure::Rejected.wire_error());
        assert!(
            state_value(&hub)["configError"].is_string(),
            "and the pane explains the real reason"
        );
    }

    // Anything that can reach the port can send a wrong code, so a rejected
    // pairing must not move the file — least of all reverting a setting the other
    // instance just wrote.
    #[cfg(unix)]
    #[test]
    fn a_rejected_pairing_code_does_not_touch_the_config() {
        use std::os::unix::fs::MetadataExt;
        let _cfg = TestConfig::new();
        let ours = loaded_hub();
        ours.update_config(|c| arm(c, "AAAA-BBBB"));

        // The other instance wrote last, with settings of its own.
        let theirs = loaded_hub();
        theirs.update_config(|c| {
            c.enabled = true;
            c.port = 9100;
        });

        let path = crate::remotestore::config_path();
        let before = std::fs::read(&path).unwrap();
        let before_inode = std::fs::metadata(&path).unwrap().ino();

        let why = pair_device(&ours, "ZZZZ-YYYY", "phone", None, "").expect_err("no credential");
        assert_eq!(why, PairFailure::Rejected);
        assert_eq!(why.wire_error(), "pairing rejected");

        assert_eq!(
            std::fs::read(&path).unwrap(),
            before,
            "file is byte-identical"
        );
        assert_eq!(
            std::fs::metadata(&path).unwrap().ino(),
            before_inode,
            "the file was not rewritten"
        );
        let cfg = ours.config();
        assert_eq!(cfg.pairing_code, "AAAA-BBBB", "the code is still armed");
        assert!(cfg.devices.is_empty());
        assert!(!cfg.enabled, "our in-memory settings are untouched");
        assert_eq!(cfg.port, 0);
    }

    // A code has a 10-minute life: redeeming past it — even with the right code —
    // is declined, and the attempt burns the code so it stops sitting armed in
    // remote.json.
    #[test]
    fn an_expired_code_is_declined_and_cleared() {
        let _cfg = TestConfig::new();
        let hub = loaded_hub();
        hub.update_config(|c| {
            c.pairing_code = "AAAA-BBBB".to_string();
            c.pairing_code_armed_at =
                crate::status::now_millis() - PAIRING_CODE_TTL.as_millis() as i64 - 1;
        });

        let why = pair_device(&hub, "AAAA-BBBB", "phone", None, "").expect_err("no credential");
        assert_eq!(why, PairFailure::Expired);
        assert_eq!(
            why.wire_error(),
            "pairing rejected",
            "the phone's remedy is the same: ask for a fresh code"
        );

        let disk = load_config();
        assert!(disk.pairing_code.is_empty(), "the expired code is burned");
        assert_eq!(disk.pairing_code_armed_at, 0);
        assert!(hub.config().devices.is_empty(), "nothing was minted");

        // The next attempt sees no code at all — a plain rejection, no write.
        assert_eq!(
            pair_device(&hub, "AAAA-BBBB", "phone", None, "").expect_err("still no credential"),
            PairFailure::Rejected
        );
    }

    #[test]
    fn a_pairing_code_says_when_it_stops_working() {
        let _cfg = TestConfig::new();
        let hub = loaded_hub();
        let payload = arm_pairing_payload(&hub, false).expect("armed");
        assert_eq!(
            payload["expiresAt"].as_i64(),
            Some(hub.config().pairing_code_armed_at + PAIRING_CODE_TTL.as_millis() as i64)
        );
    }

    #[test]
    fn an_unstamped_code_is_not_expired() {
        assert!(!pairing_code_expired(0));
        assert!(!pairing_code_expired(crate::status::now_millis()));
        assert!(pairing_code_expired(
            crate::status::now_millis() - PAIRING_CODE_TTL.as_millis() as i64 - 1
        ));
    }

    // Startup sweeps a code that expired while nobody tried it, so a stale code
    // doesn't stay redeemable across restarts just because no one guessed it —
    // and stamps an unstamped one so its life starts here rather than ending here.
    #[test]
    fn startup_clears_an_expired_code_but_keeps_a_fresh_one() {
        let _cfg = TestConfig::new();
        let hub = loaded_hub();
        hub.update_config(|c| {
            c.pairing_code = "AAAA-BBBB".to_string();
            c.pairing_code_armed_at =
                crate::status::now_millis() - PAIRING_CODE_TTL.as_millis() as i64 - 1;
        });
        sweep_pairing_code(&hub);
        assert!(load_config().pairing_code.is_empty());

        hub.update_config(|c| arm(c, "CCCC-DDDD"));
        sweep_pairing_code(&hub);
        assert_eq!(load_config().pairing_code, "CCCC-DDDD");

        // An instance on the previous release rewrote the file, keeping the code
        // but dropping the stamp it doesn't know about. Startup gives it a fresh
        // one instead of reading the missing stamp as age.
        let armed_before = crate::status::now_millis();
        hub.update_config(|c| {
            c.pairing_code = "EEEE-FFFF".to_string();
            c.pairing_code_armed_at = 0;
        });
        sweep_pairing_code(&hub);
        let disk = load_config();
        assert_eq!(disk.pairing_code, "EEEE-FFFF", "a fresh code survives");
        assert!(disk.pairing_code_armed_at >= armed_before, "stamped now");
    }

    // The version-skew case at redemption: a phone arrives with the right code
    // whose stamp the other instance stripped. It pairs, rather than being
    // declined and burned for looking old.
    #[test]
    fn a_stripped_stamp_is_restamped_rather_than_declined() {
        let _cfg = TestConfig::new();
        let hub = loaded_hub();
        hub.update_config(|c| {
            c.pairing_code = "AAAA-BBBB".to_string();
            c.pairing_code_armed_at = 0;
        });

        let (id, _token) = pair_device(&hub, "AAAA-BBBB", "phone", None, "").expect("pair");
        assert_eq!(device_ids(&hub), vec![id]);

        // A wrong code against an unstamped one still costs no write, so the code
        // stays armed and unstamped for the phone that has it.
        hub.update_config(|c| {
            c.pairing_code = "CCCC-DDDD".to_string();
            c.pairing_code_armed_at = 0;
        });
        assert_eq!(
            pair_device(&hub, "WRON-GGGG", "phone", None, "").expect_err("no credential"),
            PairFailure::Rejected
        );
        let disk = load_config();
        assert_eq!(disk.pairing_code, "CCCC-DDDD");
        assert_eq!(disk.pairing_code_armed_at, 0, "a decline wrote nothing");
    }

    #[test]
    fn the_listen_failure_names_the_cause() {
        use std::io::{Error, ErrorKind};
        let in_use = listen_failure_message(8765, Some(&Error::from(ErrorKind::AddrInUse)));
        assert!(
            in_use.contains("8765") && in_use.contains("already in use"),
            "{in_use}"
        );
        let denied = listen_failure_message(80, Some(&Error::from(ErrorKind::PermissionDenied)));
        assert!(denied.contains("above 1024"), "{denied}");
        assert!(!denied.contains("already in use"), "{denied}");
        let unknown = listen_failure_message(8765, None);
        assert!(unknown.contains("8765"), "{unknown}");
        assert!(!unknown.contains("already in use"), "{unknown}");
    }

    #[test]
    fn state_reports_the_bind_error() {
        let hub = RemoteHub::default();
        assert_eq!(state_value(&hub)["bindError"], Value::Null);
        hub.set_bind_error(Some("Port 8765 is already in use.".into()));
        assert_eq!(
            state_value(&hub)["bindError"],
            json!("Port 8765 is already in use.")
        );
        hub.set_bind_error(None);
        assert_eq!(state_value(&hub)["bindError"], Value::Null);
    }

    #[test]
    fn ct_eq_matches_only_identical() {
        assert!(ct_eq(b"abc", b"abc"));
        assert!(!ct_eq(b"abc", b"abd"));
        assert!(!ct_eq(b"abc", b"ab"));
    }

    #[test]
    fn match_code_is_four_digits() {
        for _ in 0..64 {
            let c = gen_match_code();
            assert_eq!(c.len(), 4);
            assert!(c.chars().all(|ch| ch.is_ascii_digit()));
        }
    }

    #[test]
    fn pair_request_is_one_at_a_time_and_delivers_decision() {
        let hub = RemoteHub::default();
        let (id, code, rx) = hub.begin_pair_request().expect("first request registers");
        assert_eq!(code.len(), 4);

        // A second request while one is pending is refused (caller replies busy).
        assert!(hub.begin_pair_request().is_none(), "expected one-at-a-time");

        // The Allow/Deny from the command reaches the waiting connection thread.
        hub.respond_pair_request(&id, true);
        assert_eq!(rx.try_recv(), Ok(true));

        // Responding again is a no-op (the slot was cleared on resolve).
        hub.respond_pair_request(&id, false);
        assert_eq!(rx.try_recv(), Err(TryRecvError::Disconnected));
    }

    #[test]
    fn clear_pair_request_only_matches_its_own_id() {
        let hub = RemoteHub::default();
        let (id, _code, _rx) = hub.begin_pair_request().expect("request registers");
        hub.clear_pair_request("some-other-id");
        assert!(
            hub.inner.pending_pair.lock().unwrap().is_some(),
            "a mismatched id must not clear the pending request"
        );
        hub.clear_pair_request(&id);
        assert!(hub.inner.pending_pair.lock().unwrap().is_none());
    }

    // A phone that was away (locked, reconnecting) must get back exactly the bytes
    // it missed: replaying the screen instead leaves a running full-screen program
    // drawing its next incremental update onto cells that don't match.
    #[test]
    fn resume_hands_back_only_the_missed_slice() {
        let hub = RemoteHub::default();
        assert_eq!(hub.ring_push("t1", "hello ", (80, 24)), 6);
        let away_at = hub.ring_push("t1", "world", (80, 24));
        hub.ring_push("t1", " again", (80, 24));

        let (missed, off) = hub.ring_since("t1", away_at).expect("offset still held");
        assert_eq!(missed, " again");
        assert_eq!(off, 17);
        // Caught up: nothing to apply, and the screen is left alone.
        assert_eq!(hub.ring_since("t1", off), Some((String::new(), 17)));
    }

    #[test]
    fn resume_falls_back_to_a_replay_when_the_offset_is_unusable() {
        let hub = RemoteHub::default();
        let big = "x".repeat(RING_CAP);
        hub.ring_push("t1", "scrolled away", (80, 24));
        hub.ring_push("t1", &big, (80, 24));

        // Older than the ring still holds — only a full replay can resync.
        assert!(hub.ring_since("t1", 0).is_none());
        // Ahead of the stream (a terminal that restarted under the same id).
        assert!(hub.ring_since("t1", 1_000_000).is_none());
        // Unknown terminal: nothing to resume from.
        assert!(hub.ring_since("nope", 0).is_none());
    }

    #[test]
    fn seed_replays_the_recent_tail_from_a_clean_row() {
        let hub = RemoteHub::default();
        hub.ring_push("t1", "line one\nline two\n", (80, 24));
        assert_eq!(
            hub.ring_seed("t1"),
            ("line one\nline two\n".to_string(), 18),
            "a short stream seeds whole — nothing was cut mid-line"
        );

        // Past the seed cap the replay is trimmed to the tail, dropping the
        // partial first line so it starts on a row boundary.
        let filler = "y".repeat(SEED_CAP);
        hub.ring_push("t1", &filler, (80, 24));
        hub.ring_push("t1", "\ntail", (80, 24));
        let (data, off) = hub.ring_seed("t1");
        assert_eq!(data, "tail");
        assert_eq!(off, 18 + SEED_CAP as u64 + 5);
    }

    // An agent turns bracketed paste on once, as it starts. A phone that opens the
    // tab later must still learn of it: without it, it types a prompt and its Enter
    // as one piece, which the agent takes as pasted text and never submits.
    #[test]
    fn a_seed_restores_modes_set_before_its_tail() {
        let hub = RemoteHub::default();
        hub.ring_push("t1", "\x1b[?2004h", (80, 24));
        hub.ring_push("t1", &"y".repeat(RING_CAP), (80, 24));
        hub.ring_push("t1", "\ntail", (80, 24));
        let (data, off) = hub.ring_seed("t1");
        assert_eq!(data, "\x1b[?2004htail");
        assert_eq!(
            off,
            8 + RING_CAP as u64 + 5,
            "the restored modes aren't output"
        );
    }

    // The phone clears its screen before a seed. Put on the alternate screen, what
    // the shell printed before the program started is gone once the program quits.
    #[test]
    fn a_seed_leaves_what_came_before_a_full_screen_program_on_the_normal_screen() {
        let hub = RemoteHub::default();
        let shell = "$ make\nbuilt\n$ vim\n";
        hub.ring_push("t1", shell, (80, 24));
        hub.ring_push("t1", "\x1b[?1049h\x1b[?1000hframe", (80, 24));
        assert_eq!(
            hub.ring_seed("t1").0,
            format!("{shell}\x1b[?1049h\x1b[?1000hframe")
        );
    }

    #[test]
    fn a_seed_keeps_a_programs_last_frames_off_the_normal_screen() {
        let hub = RemoteHub::default();
        hub.ring_push("t1", "\x1b[?1049h", (80, 24));
        hub.ring_push("t1", &"frame\n".repeat(RING_CAP / 6 + 1), (80, 24));
        hub.ring_push("t1", "\x1b[?1049l$ ", (80, 24));
        let (data, _) = hub.ring_seed("t1");
        assert!(data.starts_with("\x1b[?1049hframe\n"), "{:?}", &data[..20]);
        assert!(data.ends_with("frame\n\x1b[?1049l$ "));
    }

    #[test]
    fn a_seed_keeps_the_modes_an_agent_turned_on_long_ago() {
        let hub = RemoteHub::default();
        hub.ring_push("t1", "\x1b[?2004h\x1b[?1004h", (80, 24));
        hub.ring_push("t1", &"y".repeat(SEED_CAP), (80, 24));
        hub.ring_push("t1", "\ntail", (80, 24));
        assert_eq!(hub.ring_seed("t1").0, "\x1b[?2004h\x1b[?1004htail");
    }

    #[test]
    fn code_normalization_ignores_dashes_and_case() {
        assert_eq!(normalize_code("ab12-CD34"), "AB12CD34");
        assert_eq!(normalize_code(" a b "), "AB");
        assert_eq!(normalize_code("AB12CD34"), normalize_code("ab12-cd34"));
    }

    #[test]
    fn sha256_hex_is_stable_and_hex() {
        let h = sha256_hex(b"token");
        assert_eq!(h.len(), 64);
        assert!(h.chars().all(|c| c.is_ascii_hexdigit()));
        assert_eq!(h, sha256_hex(b"token"));
        assert_ne!(h, sha256_hex(b"token2"));
    }

    #[test]
    fn token_is_random_and_nonempty() {
        assert_ne!(gen_token(), gen_token());
        assert!(!gen_token().is_empty());
    }

    #[test]
    fn effective_port_defaults_zero() {
        // Explicit non-dev flavor so the test doesn't depend on the compile profile
        // (unit tests build in debug, where is_dev_instance() is true).
        assert_eq!(effective_port_for(0, false), DEFAULT_PORT);
        assert_eq!(effective_port_for(9000, false), 9000);
    }

    #[test]
    fn saving_the_shown_port_keeps_the_configured_one() {
        assert_eq!(port_to_store(8870, 8872, true), 8870);
        assert_eq!(port_to_store(0, DEFAULT_PORT + 2, true), 0);
        assert_eq!(port_to_store(9000, 9000, false), 9000);
        assert_eq!(port_to_store(8870, 9100, true), 9100);
        assert_eq!(port_to_store(0, 9100, false), 9100);
    }

    #[test]
    fn effective_port_dev_offset() {
        // Dev sits at prod + 2 (8766 is the Mac-to-Mac peer host) for any base.
        assert_eq!(effective_port_for(0, true), DEFAULT_PORT + 2);
        assert_eq!(effective_port_for(9000, true), 9002);
        assert_ne!(effective_port_for(0, true), 8766);
    }

    #[test]
    fn device_push_scope_matches_flavor() {
        // Legacy entry (None/empty paired id) belongs to prod.
        assert!(device_in_push_scope(None, "prod", "prod"));
        assert!(!device_in_push_scope(None, "dev", "prod"));
        assert!(device_in_push_scope(Some(""), "prod", "prod"));
        assert!(!device_in_push_scope(Some(""), "dev", "prod"));
        // Explicitly paired entries match only their own instance.
        assert!(device_in_push_scope(Some("dev"), "dev", "prod"));
        assert!(!device_in_push_scope(Some("dev"), "prod", "prod"));
        assert!(device_in_push_scope(Some("prod"), "prod", "prod"));
        assert!(!device_in_push_scope(Some("prod"), "dev", "prod"));
    }

    #[test]
    fn apply_push_token_clears_stale_duplicate_records() {
        let b64 = |b: [u8; 32]| base64::engine::general_purpose::STANDARD.encode(b);
        let mut devices = vec![
            // A stale pairing for the same physical phone, still holding "deadbeef"
            // with fail-open prefs.
            Device {
                id: "old".into(),
                apns_token: "deadbeef".into(),
                apns_env: "production".into(),
                push_key: b64([1u8; 32]),
                ..Default::default()
            },
            // The freshly re-paired record that now registers "deadbeef".
            Device {
                id: "new".into(),
                ..Default::default()
            },
            // A different physical device — must be left untouched.
            Device {
                id: "other".into(),
                apns_token: "cafe".into(),
                apns_env: "production".into(),
                push_key: b64([2u8; 32]),
                ..Default::default()
            },
        ];

        let key = b64([9u8; 32]);
        let prefs = PushPreferences {
            waiting: true,
            done: false,
            error: true,
            automation_started: true,
            automation_done: false,
            automation_error: true,
            weekly_recap: true,
            ci: true,
            disk: true,
            generate: true,
            signin: true,
            share: true,
            count: true,
        };
        let reg = |token: &str| PushRegistration {
            platform: "",
            token: token.into(),
            env: "sandbox".into(),
            key: key.clone(),
            prefs,
            projects: Default::default(),
        };
        assert!(apply_push_token(&mut devices, "new", &reg("deadbeef")));

        let new = devices.iter().find(|d| d.id == "new").unwrap();
        assert_eq!(new.apns_token, "deadbeef");
        assert_eq!(new.apns_env, "sandbox");
        assert_eq!(new.push_key, key);
        assert_eq!(
            (new.push_waiting, new.push_done, new.push_error),
            (true, false, true)
        );
        assert_eq!(
            (
                new.push_automation_started,
                new.push_automation_done,
                new.push_automation_error,
            ),
            (true, false, true)
        );
        assert!(new.push_weekly_recap);
        assert!(new.push_disk);

        // The stale record survives but loses its push identity, so it stops pushing.
        let old = devices.iter().find(|d| d.id == "old").unwrap();
        assert!(old.apns_token.is_empty());
        assert!(old.apns_env.is_empty());
        assert!(old.push_key.is_empty());

        // A device with a different token keeps everything.
        let other = devices.iter().find(|d| d.id == "other").unwrap();
        assert_eq!(other.apns_token, "cafe");
        assert_eq!(other.apns_env, "production");
        assert_eq!(other.push_key, b64([2u8; 32]));

        assert_eq!(devices.len(), 3);

        // An unknown device id reports not-paired and mutates nothing — not even
        // other records holding the same token.
        assert!(!apply_push_token(&mut devices, "ghost", &reg("deadbeef")));
        let new = devices.iter().find(|d| d.id == "new").unwrap();
        assert_eq!(new.apns_token, "deadbeef");
        assert_eq!(
            (new.push_waiting, new.push_done, new.push_error),
            (true, false, true)
        );
    }

    #[test]
    fn recipient_selection_honors_prefs_token_key_and_connection() {
        let b64 = |b: [u8; 32]| base64::engine::general_purpose::STANDARD.encode(b);
        let dev = |id: &str, token: &str, key: String, prefs: (bool, bool, bool)| Device {
            id: id.into(),
            apns_token: token.into(),
            apns_env: "production".into(),
            push_key: key,
            push_waiting: prefs.0,
            push_done: prefs.1,
            push_error: prefs.2,
            ..Default::default()
        };

        let mut automation = dev("automation", "ee", b64([6u8; 32]), (false, false, false));
        automation.push_automation_done = true;
        let mut disk = dev("disk", "ff", b64([7u8; 32]), (false, false, false));
        disk.push_disk = true;
        let devices = vec![
            // Opted in with a valid key: an alert recipient and a clear recipient.
            dev("opted", "aa", b64([1u8; 32]), (true, false, false)),
            // All prefs off: excluded from alerts, still a clear recipient.
            dev("muted", "bb", b64([2u8; 32]), (false, false, false)),
            // Connected: excluded from alerts, still a clear recipient.
            dev("connected", "cc", b64([3u8; 32]), (true, true, true)),
            // No token: excluded from both.
            dev("notoken", "", b64([4u8; 32]), (true, true, true)),
            // Wrong-length push key: excluded from both.
            dev(
                "badkey",
                "dd",
                base64::engine::general_purpose::STANDARD.encode([5u8; 16]),
                (true, true, true),
            ),
            automation,
            disk,
        ];

        let connected: HashSet<String> = ["connected".to_string()].into_iter().collect();

        let alerted = alert_recipients(&devices, &connected);
        let ids: Vec<&str> = alerted.iter().map(|d| d.id.as_str()).collect();
        assert_eq!(ids, ["opted", "automation", "disk"]);
        let told_of_the_disk: Vec<bool> = alerted.iter().map(|d| d.push_disk).collect();
        assert_eq!(told_of_the_disk, [false, false, true]);
    }

    #[test]
    fn config_roundtrips_through_json() {
        let cfg = RemoteConfig {
            enabled: true,
            port: 9000,
            pairing_code: "AB12-CD34".into(),
            pairing_code_armed_at: 42,
            pairing_code_by_peer: true,
            tailscale: true,
            push_relay: "http://localhost:3000/api/push".into(),
            keep_awake: true,
            server_id: Some("srv-1".into()),
            dev_server_id: Some("dev-1".into()),
            devices: vec![Device {
                id: "d1".into(),
                name: "iPhone".into(),
                token_hash: sha256_hex(b"t"),
                created_at: 42,
                apns_token: "deadbeef".into(),
                apns_env: "sandbox".into(),
                push_key: base64::engine::general_purpose::STANDARD.encode([7u8; 32]),
                push_platform: PUSH_PLATFORM_FCM.into(),
                push_waiting: true,
                push_done: false,
                push_error: true,
                push_automation_started: false,
                push_automation_done: true,
                push_automation_error: false,
                push_weekly_recap: true,
                push_ci: true,
                push_disk: true,
                push_generate: true,
                push_signin: true,
                push_share: true,
                push_count: true,
                push_projects: [("blog".to_string(), "off".to_string())].into(),
                live_updates: true,
                live_token: String::new(),
                live_env: String::new(),
                live_start_token: String::new(),
                paired_server_id: Some("srv-1".into()),
                alias: "Work iPhone".into(),
                last_seen: 43,
                last_route: "tailscale".into(),
                phone_id: "phone-1".into(),
                extra: Default::default(),
            }],
            revoked_phones: vec!["phone-0".into()],
            extra: Default::default(),
        };
        let s = serde_json::to_string(&cfg).unwrap();
        let back: RemoteConfig = serde_json::from_str(&s).unwrap();
        assert_eq!(back.port, 9000);
        assert!(back.enabled);
        assert_eq!(back.server_id.as_deref(), Some("srv-1"));
        assert_eq!(back.dev_server_id.as_deref(), Some("dev-1"));
        assert_eq!(back.devices[0].paired_server_id.as_deref(), Some("srv-1"));
        assert_eq!(back.push_relay, "http://localhost:3000/api/push");
        assert_eq!(back.effective_relay(), "http://localhost:3000/api/push");
        assert_eq!(back.devices.len(), 1);
        assert_eq!(back.devices[0].id, "d1");
        assert_eq!(back.devices[0].apns_token, "deadbeef");
        assert_eq!(back.devices[0].apns_env, "sandbox");
        assert_eq!(back.devices[0].push_platform, PUSH_PLATFORM_FCM);
        assert!(back.keep_awake);
        assert_eq!(back.devices[0].alias, "Work iPhone");
        assert_eq!(back.devices[0].last_seen, 43);
        assert_eq!(back.devices[0].last_route, "tailscale");
        assert_eq!(back.devices[0].phone_id, "phone-1");
        assert_eq!(back.devices[0].push_projects["blog"], "off");
        assert_eq!(back.revoked_phones, ["phone-0"]);
        assert!(back.pairing_code_by_peer);
        assert_eq!(
            back.devices[0].push_key,
            base64::engine::general_purpose::STANDARD.encode([7u8; 32])
        );
        assert!(back.devices[0].push_waiting);
        assert!(!back.devices[0].push_done);
        assert!(back.devices[0].push_error);
        assert!(!back.devices[0].push_automation_started);
        assert!(back.devices[0].push_automation_done);
        assert!(back.devices[0].push_weekly_recap);
        assert!(back.devices[0].push_ci);
        assert!(back.devices[0].push_disk);
        assert!(back.devices[0].push_generate);
        assert!(back.devices[0].push_signin);
        assert!(!back.devices[0].push_automation_error);
    }

    #[test]
    fn validate_apns_enforces_shape() {
        let key = base64::engine::general_purpose::STANDARD.encode([1u8; 32]);
        assert!(validate_apns("abc123", "production", &key).is_ok());
        assert!(validate_apns("ABCDEF", "sandbox", &key).is_ok());
        assert!(
            validate_apns("", "production", &key).is_err(),
            "empty token"
        );
        assert!(
            validate_apns("xyz", "production", &key).is_err(),
            "non-hex token"
        );
        assert!(
            validate_apns(&"a".repeat(201), "production", &key).is_err(),
            "over-long token"
        );
        assert!(validate_apns("ab", "staging", &key).is_err(), "bad env");
        let short = base64::engine::general_purpose::STANDARD.encode([1u8; 16]);
        assert!(
            validate_apns("ab", "production", &short).is_err(),
            "16-byte key"
        );
        assert!(
            validate_apns("ab", "production", "not base64!!").is_err(),
            "bad base64"
        );
    }

    #[test]
    fn validate_push_checks_each_platform() {
        let key = base64::engine::general_purpose::STANDARD.encode([1u8; 32]);
        let fcm = "cZ1-x_Y:APA91bH-abc_DEF123";
        assert_eq!(validate_push("apns", "abc123", "production", &key), Ok(""));
        assert_eq!(validate_push("fcm", fcm, "", &key), Ok(PUSH_PLATFORM_FCM));
        assert_eq!(
            validate_push("fcm", fcm, "production", &key),
            Ok(PUSH_PLATFORM_FCM),
            "an env sent with an FCM token is ignored"
        );
        assert!(
            validate_push("apns", fcm, "production", &key).is_err(),
            "FCM token as APNs"
        );
        assert!(
            validate_push("apns", "abc123", "", &key).is_err(),
            "APNs needs an env"
        );
        assert!(validate_push("fcm", "", "", &key).is_err(), "empty token");
        assert!(
            validate_push("fcm", "bad token!", "", &key).is_err(),
            "outside the alphabet"
        );
        assert!(validate_push("fcm", &"a".repeat(4096), "", &key).is_ok());
        assert!(
            validate_push("fcm", &"a".repeat(4097), "", &key).is_err(),
            "over-long token"
        );
        let short = base64::engine::general_purpose::STANDARD.encode([1u8; 16]);
        assert!(
            validate_push("fcm", fcm, "", &short).is_err(),
            "16-byte key"
        );
        assert_eq!(
            validate_push("webpush", fcm, "", &key),
            Err("invalid platform".into())
        );
        assert_eq!(
            validate_push("", fcm, "", &key),
            Err("invalid platform".into())
        );
    }

    #[test]
    fn push_frames_parse_into_registrations() {
        let key = base64::engine::general_purpose::STANDARD.encode([1u8; 32]);

        // iOS's frame names no platform: it's APNs, stored as the empty platform.
        let apns = push_registration(
            "apnsToken",
            &json!({ "t": "apnsToken", "token": "abc123", "env": "sandbox", "key": key }),
        )
        .unwrap();
        assert_eq!((apns.platform, apns.env.as_str()), ("", "sandbox"));
        assert!(apns.prefs.waiting && apns.prefs.done && apns.prefs.error);
        assert!(!apns.prefs.automation_started);
        assert!(
            !apns.prefs.weekly_recap,
            "older phones can't show the recap"
        );
        assert!(!apns.prefs.ci, "older phones can't show CI results");
        assert!(!apns.prefs.disk, "older phones have no switch for it");
        assert!(!apns.prefs.count, "older phones show no count");

        // `apnsToken` stays APNs even if it names another platform.
        assert!(push_registration(
            "apnsToken",
            &json!({ "token": "cZ1:APA91b", "platform": "fcm", "key": key }),
        )
        .is_err());

        let fcm = push_registration(
            "pushToken",
            &json!({
                "t": "pushToken", "platform": "fcm", "token": "cZ1:APA91b-x_y",
                "env": "production", "key": key,
                "notify": { "waiting": false, "automationDone": true, "weeklyRecap": true, "ci": true, "disk": true, "count": true },
            }),
        )
        .unwrap();
        assert!(fcm.prefs.weekly_recap);
        assert!(fcm.prefs.ci);
        assert!(fcm.prefs.disk);
        assert!(fcm.prefs.count);
        assert_eq!(fcm.platform, PUSH_PLATFORM_FCM);
        assert_eq!(fcm.token, "cZ1:APA91b-x_y");
        assert_eq!(fcm.env, "", "FCM has no environment");
        assert_eq!(fcm.key, key);
        assert!(!fcm.prefs.waiting && fcm.prefs.done && fcm.prefs.automation_done);

        let apns = push_registration(
            "pushToken",
            &json!({ "platform": "apns", "token": "ABCDEF", "env": "production", "key": key }),
        )
        .unwrap();
        assert_eq!((apns.platform, apns.env.as_str()), ("", "production"));

        assert_eq!(
            push_registration("pushToken", &json!({ "token": "abc", "key": key }))
                .err()
                .as_deref(),
            Some("invalid platform")
        );
    }

    #[test]
    fn push_tokens_are_unique_per_platform() {
        let b64 = |b: [u8; 32]| base64::engine::general_purpose::STANDARD.encode(b);
        let prefs = PushPreferences::from_notify(None);
        let mut devices = vec![
            // An Android phone's stale pairing holding the same FCM token.
            Device {
                id: "old-android".into(),
                apns_token: "tok".into(),
                push_platform: PUSH_PLATFORM_FCM.into(),
                push_key: b64([1u8; 32]),
                ..Default::default()
            },
            // An APNs record whose token happens to read the same: not the same phone.
            Device {
                id: "iphone".into(),
                apns_token: "tok".into(),
                apns_env: "production".into(),
                push_key: b64([2u8; 32]),
                ..Default::default()
            },
            Device {
                id: "android".into(),
                ..Default::default()
            },
        ];
        let fcm = PushRegistration {
            platform: PUSH_PLATFORM_FCM,
            token: "tok".into(),
            env: String::new(),
            key: b64([3u8; 32]),
            prefs,
            projects: Default::default(),
        };
        assert!(apply_push_token(&mut devices, "android", &fcm));

        let by_id =
            |devices: &[Device], id: &str| devices.iter().find(|d| d.id == id).cloned().unwrap();
        let android = by_id(&devices, "android");
        assert_eq!(android.apns_token, "tok");
        assert_eq!(android.push_platform, PUSH_PLATFORM_FCM);
        assert_eq!(android.apns_env, "");
        let old = by_id(&devices, "old-android");
        assert!(
            old.apns_token.is_empty() && old.push_key.is_empty() && old.push_platform.is_empty()
        );
        let iphone = by_id(&devices, "iphone");
        assert_eq!(iphone.apns_token, "tok");
        assert_eq!(iphone.push_key, b64([2u8; 32]));

        // The same record registering over APNs is an APNs record again.
        let apns = PushRegistration {
            platform: "",
            token: "abcd".into(),
            env: "sandbox".into(),
            key: b64([4u8; 32]),
            prefs,
            projects: Default::default(),
        };
        assert!(apply_push_token(&mut devices, "android", &apns));
        let android = by_id(&devices, "android");
        assert_eq!(android.push_platform, "");
        assert_eq!(android.apns_env, "sandbox");
    }

    #[test]
    fn relay_bodies_name_the_platform_or_the_apns_env() {
        let b64 = |b: [u8; 32]| base64::engine::general_purpose::STANDARD.encode(b);
        let apns = make_push_device(&Device {
            id: "iphone".into(),
            apns_token: "abcd".into(),
            apns_env: "sandbox".into(),
            push_key: b64([1u8; 32]),
            ..Default::default()
        })
        .unwrap();
        let fcm = make_push_device(&Device {
            id: "android".into(),
            apns_token: "cZ1:APA91b".into(),
            push_platform: PUSH_PLATFORM_FCM.into(),
            push_key: b64([2u8; 32]),
            ..Default::default()
        })
        .unwrap();
        let parse = |s: String| serde_json::from_str::<Value>(&s).unwrap();

        let alert = parse(relay_body(&apns, "blob".into(), Some("cid"), false));
        assert_eq!(
            alert,
            json!({ "token": "abcd", "env": "sandbox", "blob": "blob", "collapseId": "cid" })
        );
        let clear = parse(relay_body(&apns, "blob".into(), None, true));
        assert_eq!(
            clear,
            json!({ "token": "abcd", "env": "sandbox", "blob": "blob", "type": "background" })
        );

        let alert = parse(relay_body(&fcm, "blob".into(), Some("cid"), false));
        assert_eq!(
            alert,
            json!({ "token": "cZ1:APA91b", "platform": "fcm", "blob": "blob", "collapseId": "cid" })
        );
        let clear = parse(relay_body(&fcm, "blob".into(), None, true));
        assert_eq!(
            clear,
            json!({ "token": "cZ1:APA91b", "platform": "fcm", "blob": "blob", "type": "background" })
        );
    }

    #[test]
    fn dedup_pushes_new_and_changed_only() {
        let mut seen = HashMap::new();
        let e = |k: &str, v: &str, ts: i64| (k.to_string(), v.to_string(), ts);

        // First sighting of both -> both push, nothing vanished yet.
        let (out, vanished) = dedup_status_pushes(
            &mut seen,
            "proj",
            &[e("a", "Waiting", 1), e("b", "Done", 1)],
        );
        assert_eq!(out.len(), 2);
        assert!(vanished.is_empty());

        // Identical re-report -> nothing.
        let (out, vanished) = dedup_status_pushes(
            &mut seen,
            "proj",
            &[e("a", "Waiting", 2), e("b", "Done", 2)],
        );
        assert!(out.is_empty(), "unchanged values dedup");
        assert!(vanished.is_empty());

        // a's value changed -> only a pushes.
        let (out, vanished) =
            dedup_status_pushes(&mut seen, "proj", &[e("a", "Error", 3), e("b", "Done", 3)]);
        assert_eq!(out, vec![e("a", "Error", 3)]);
        assert!(vanished.is_empty());

        // b vanished from the store -> reported once (for withdrawal), and its map
        // entry is dropped so if it reappears it counts as new again.
        let (out, vanished) = dedup_status_pushes(&mut seen, "proj", &[e("a", "Error", 4)]);
        assert!(out.is_empty());
        assert_eq!(vanished, vec!["b".to_string()], "b's vanish reported once");
        let (out, vanished) =
            dedup_status_pushes(&mut seen, "proj", &[e("a", "Error", 5), e("b", "Done", 5)]);
        assert_eq!(
            out,
            vec![e("b", "Done", 5)],
            "b re-notifies after vanishing"
        );
        assert!(
            vanished.is_empty(),
            "b's vanish not re-reported on the next event"
        );

        // A different project's key with the same name is independent.
        let (out, vanished) = dedup_status_pushes(&mut seen, "other", &[e("a", "Error", 6)]);
        assert_eq!(out, vec![e("a", "Error", 6)]);
        assert!(vanished.is_empty());
    }

    #[test]
    fn auto_review_detected_from_codex_config() {
        assert!(approvals_auto_reviewed(
            "approvals_reviewer = \"auto_review\"\n"
        ));
        assert!(approvals_auto_reviewed(
            "  approvals_reviewer=\"guardian_subagent\""
        ));
        assert!(approvals_auto_reviewed(
            "model = \"gpt-5\"\n[profiles.work]\napprovals_reviewer   =   'auto_review'\n"
        ));

        assert!(!approvals_auto_reviewed(""));
        assert!(!approvals_auto_reviewed("approvals_reviewer = \"user\"\n"));
        assert!(!approvals_auto_reviewed(
            "# approvals_reviewer = \"auto_review\"\n"
        ));
        assert!(!approvals_auto_reviewed(
            "approvals_policy = \"auto_review\""
        ));
        assert!(
            !approvals_auto_reviewed("approvals_reviewer_note = \"auto_review\""),
            "key must be followed by ="
        );
    }

    #[test]
    fn only_codex_waiting_is_deferred() {
        assert!(is_codex_waiting("codex_%3", STATUS_WAITING));
        assert!(!is_codex_waiting("codex_%3", STATUS_DONE));
        assert!(!is_codex_waiting("claude_code_abc123", STATUS_WAITING));
        assert!(!is_codex_waiting("", STATUS_WAITING));
    }

    #[test]
    fn deferred_job_fires_only_while_the_same_wait_stands() {
        let entry = |key: &str, value: &str, ts: i64| StatusEntry {
            key: key.into(),
            value: value.into(),
            timestamp: ts,
            ..Default::default()
        };

        let waiting = [entry("codex_%3", STATUS_WAITING, 100)];
        assert!(still_waiting(&waiting, "codex_%3", 100));

        // The auto reviewer approved: same key, resolved value.
        assert!(!still_waiting(
            &[entry("codex_%3", "Running", 140)],
            "codex_%3",
            100
        ));
        assert!(!still_waiting(
            &[entry("codex_%3", STATUS_DONE, 140)],
            "codex_%3",
            100
        ));

        // Waiting again on a newer request — that one scheduled its own timer.
        assert!(!still_waiting(
            &[entry("codex_%3", STATUS_WAITING, 140)],
            "codex_%3",
            100
        ));

        // The pane went away entirely.
        assert!(!still_waiting(&[], "codex_%3", 100));
        assert!(!still_waiting(&waiting, "codex_%9", 100));
    }

    #[test]
    fn collapse_id_is_deterministic_hex_60() {
        let id = push_collapse_id("srv-a", "web-app", "pane-1");
        assert_eq!(id.len(), 60);
        assert!(id.chars().all(|c| c.is_ascii_hexdigit()));
        assert_eq!(
            id,
            push_collapse_id("srv-a", "web-app", "pane-1"),
            "deterministic"
        );
        assert_ne!(
            id,
            push_collapse_id("srv-a", "web-app", "pane-2"),
            "key participates"
        );
        assert_ne!(
            id,
            push_collapse_id("srv-a", "other", "pane-1"),
            "project participates"
        );
        assert_ne!(
            id,
            push_collapse_id("srv-b", "web-app", "pane-1"),
            "server participates"
        );
    }

    #[test]
    fn alert_payload_carries_server_id_and_fields() {
        let job = PushJob {
            terminal: "Ultracode".into(),
            terminal_id: "term-42".into(),
            value: STATUS_WAITING.into(),
            ts: 123,
            key: "pane-1".into(),
            collapse_id: "ignored".into(),
            actions: Vec::new(),
            turn_start: 0,
        };
        let v: Value = serde_json::from_str(&alert_payload(
            "srv-a",
            "web-app-a1b2c3",
            "Web App-a1b2c3",
            &job,
            &Value::Null,
            None,
        ))
        .unwrap();
        assert!(v.get("actions").is_none(), "no answers offered, no key");
        assert!(v.get("summary").is_none() && v.get("changes").is_none());
        let detail =
            json!({ "summary": "Ship it?", "changes": { "files": 2, "added": 9, "removed": 1 } });
        let done: Value = serde_json::from_str(&alert_payload(
            "srv-a",
            "web-app-a1b2c3",
            "Web App-a1b2c3",
            &job,
            &detail,
            Some(icon_count::Count { waiting: 2, at: 5 }),
        ))
        .unwrap();
        assert!(v.get("waiting").is_none(), "a phone that shows no count");
        assert_eq!(
            (&done["waiting"], &done["waitingAt"]),
            (&json!(2), &json!(5))
        );
        assert_eq!(done["summary"], "Ship it?");
        assert_eq!(done["changes"]["added"], 9);
        assert_eq!(
            done["project"], "web-app-a1b2c3",
            "detail never replaces a field"
        );
        assert_eq!(v["serverId"], "srv-a");
        // Matching keys off the file name; the phone shows the label.
        assert_eq!(v["project"], "web-app-a1b2c3");
        assert_eq!(v["projectLabel"], "Web App-a1b2c3");
        assert_eq!(v["target"], "terminal");
        assert_eq!(v["terminal"], "Ultracode");
        assert_eq!(v["terminalId"], "term-42");
        assert_eq!(v["status"], STATUS_WAITING);
        assert_eq!(v["ts"], 123);
        assert_eq!(v["key"], "pane-1");
    }

    #[test]
    fn automation_payload_carries_exact_job_target() {
        let v: Value = serde_json::from_str(&automation_alert_payload(
            "srv-a",
            "web-app",
            "Web App",
            "daily-review",
            "Daily review",
            "Automation finished · Nothing needed changing · $0.04",
            456,
        ))
        .unwrap();
        assert_eq!(v["serverId"], "srv-a");
        assert_eq!(v["project"], "web-app");
        assert_eq!(v["projectLabel"], "Web App");
        assert_eq!(v["target"], "automation");
        // The phone shows the name the user gave the job...
        assert_eq!(v["terminal"], "Daily review");
        // ...but deep-links and withdrawals still key off the id.
        assert_eq!(v["automationId"], "daily-review");
        assert_eq!(
            v["status"],
            "Automation finished · Nothing needed changing · $0.04"
        );
        assert_eq!(v["ts"], 456);
        assert_eq!(v["key"], "automation:daily-review");
    }

    #[test]
    fn seal_push_roundtrips() {
        let key = [9u8; 32];
        let plaintext = br#"{"project":"web","terminal":"Ultracode","status":"Waiting","ts":123}"#;
        let blob = seal_push(&key, plaintext).expect("seal");

        // Decrypt the combined SealedBox exactly as the phone's extension would.
        let raw = base64::engine::general_purpose::STANDARD
            .decode(&blob)
            .unwrap();
        assert!(raw.len() > 12 + 16, "nonce + ciphertext + tag");
        let (nonce, sealed) = raw.split_at(12);
        let cipher = Aes256Gcm::new_from_slice(&key).unwrap();
        let opened = cipher
            .decrypt(&Nonce::try_from(nonce).expect("nonce is 12 bytes"), sealed)
            .expect("open");
        assert_eq!(opened, plaintext);

        // A fresh seal uses a fresh random nonce -> different ciphertext.
        let blob2 = seal_push(&key, plaintext).unwrap();
        assert_ne!(blob, blob2, "random nonce per seal");
    }

    #[test]
    fn a_generate_request_reaches_a_phone_that_can_show_it_and_wants_waiting() {
        let dev = |waiting: bool, generate: bool| PushDevice {
            id: "d".into(),
            token: "t".into(),
            env: "sandbox".into(),
            platform: String::new(),
            key: [0u8; 32],
            push_waiting: waiting,
            push_done: true,
            push_error: true,
            push_automation_started: false,
            push_automation_done: false,
            push_automation_error: false,
            push_weekly_recap: false,
            push_ci: false,
            push_disk: false,
            push_generate: generate,
            push_signin: false,
            push_share: false,
            push_count: false,
            projects: [("blog".to_string(), "off".to_string())].into(),
        };
        assert!(dev(true, true).wants_generate_in("web"));
        assert!(!dev(true, true).wants_generate_in("blog"), "project off");
        assert!(!dev(true, false).wants_generate_in("web"), "older phone");
        assert!(!dev(false, true).wants_generate_in("web"), "waiting off");
    }

    #[test]
    fn a_signin_request_reaches_a_phone_that_can_show_it_and_wants_waiting() {
        let dev = |waiting: bool, signin: bool| PushDevice {
            id: "d".into(),
            token: "t".into(),
            env: "sandbox".into(),
            platform: String::new(),
            key: [0u8; 32],
            push_waiting: waiting,
            push_done: true,
            push_error: true,
            push_automation_started: false,
            push_automation_done: false,
            push_automation_error: false,
            push_weekly_recap: false,
            push_ci: false,
            push_disk: false,
            push_generate: false,
            push_signin: signin,
            push_share: false,
            push_count: false,
            projects: [("blog".to_string(), "off".to_string())].into(),
        };
        assert!(dev(true, true).wants_signin_in("web"));
        assert!(!dev(true, true).wants_signin_in("blog"), "project off");
        assert!(!dev(true, false).wants_signin_in("web"), "older phone");
        assert!(!dev(false, true).wants_signin_in("web"), "waiting off");
    }

    #[test]
    fn push_device_wants_filters_by_prefs() {
        let dev = |w: bool, d: bool, e: bool| PushDevice {
            id: "d".into(),
            token: "t".into(),
            env: "sandbox".into(),
            platform: String::new(),
            key: [0u8; 32],
            push_waiting: w,
            push_done: d,
            push_error: e,
            push_automation_started: false,
            push_automation_done: false,
            push_automation_error: false,
            push_weekly_recap: false,
            push_ci: false,
            push_disk: false,
            push_generate: false,
            push_signin: false,
            push_share: false,
            push_count: false,
            projects: Default::default(),
        };
        let jobs = [STATUS_WAITING, STATUS_DONE, STATUS_ERROR];

        // Only Done enabled -> only the Done job survives.
        let only_done = dev(false, true, false);
        let kept: Vec<_> = jobs.iter().filter(|s| only_done.wants(s)).collect();
        assert_eq!(kept, vec![&STATUS_DONE]);

        // All enabled -> all survive; an unknown status is never wanted.
        let all = dev(true, true, true);
        assert!(jobs.iter().all(|s| all.wants(s)));
        assert!(!all.wants("Running"));

        // All disabled -> nothing survives (such a device is dropped upstream).
        let none = dev(false, false, false);
        assert!(!jobs.iter().any(|s| none.wants(s)));
    }

    #[test]
    fn a_run_that_only_started_reaches_a_phone_that_asked() {
        let status = |v: Value| automation_result(&v).to_string();
        assert_eq!(
            status(json!({ "result": "running", "started": true })),
            "found-work"
        );
        assert_eq!(status(json!({ "result": "running" })), "running");
        assert_eq!(status(json!({ "result": "completed" })), "completed");
        assert_eq!(status(json!({ "project": "shop" })), "");
    }

    #[test]
    fn push_device_wants_automation_filters_by_prefs() {
        let dev = PushDevice {
            id: "d".into(),
            token: "t".into(),
            env: "sandbox".into(),
            platform: String::new(),
            key: [0u8; 32],
            push_waiting: false,
            push_done: false,
            push_error: false,
            push_automation_started: true,
            push_automation_done: false,
            push_automation_error: true,
            push_weekly_recap: false,
            push_ci: false,
            push_disk: false,
            push_generate: false,
            push_signin: false,
            push_share: false,
            push_count: false,
            projects: Default::default(),
        };

        assert!(dev.wants_automation("found-work"));
        assert!(dev.wants_automation("pending-window"));
        assert!(!dev.wants_automation("completed"));
        assert!(dev.wants_automation("error"));
        assert!(dev.wants_automation("timed-out"));
        assert!(!dev.wants_automation("running"));
        assert!(!dev.wants_automation("asked"));

        let asking = PushDevice {
            push_waiting: true,
            ..dev
        };
        assert!(asking.wants_automation("asked"));
    }
}
