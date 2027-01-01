// Mac-to-Mac peer host server.
//
// Pairs this Mac (the "host") with another lpm Mac (the "client"). The client's
// sidebar then shows this Mac's projects and drives them through the exact same
// ProjectDetail UI as a local project. All execution stays on this Mac; the
// client is a display/input front-end reached over the network.
//
// The design mirrors remote.rs (the mobile server): a fire-and-forget
// std::thread server, one blocking WebSocket per connection, a generation
// lifecycle, per-connection out-queue, and a bounded per-terminal output ring so
// a subscribing client is seeded without a main-window round-trip.
//
// It differs in two ways. First, dispatch is generic: only terminal I/O takes a
// Rust fast path; every other command is run by re-emitting it into the host's
// own main-window webview (`peer-invoke`) and correlating the reply
// (`peer_dispatch_reply`). That is what lets any of lpm's ~220 commands work over
// the wire without per-command server code. Second, config lives in
// ~/.lpm/peer.json (0600) and holds BOTH roles — the host device list here and
// the client peer list used by peerclient.rs — behind one shared in-memory lock.
//
// Security posture (v1) matches mobile: a per-device bearer token established by a
// single-use pairing code, only sha256(token) stored, plaintext WebSocket bound
// to loopback by default (LAN/tailnet is an explicit opt-in).
use crate::linkwatch::{nothing_yet, InboundWatch, Pace, Woke, WAKE};
use crate::ptyring::PtyRings;
use crate::rt::AppHandle;
use crate::sys::MACHINE;
use crate::{config, pty};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::io::{self, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{self, SyncSender, TryRecvError, TrySendError};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{Emitter, Listener, Manager, State};
use tungstenite::handshake::server::{ErrorResponse, Request, Response};
use tungstenite::{accept_hdr_with_config, Error as WsError, Message, WebSocket};

mod agentexec;
mod agentfiles;
mod agentstart;
mod agentturn;
mod agentwork;
mod guest;
mod guestlink;
mod hostport;
mod invite;
mod lastseen;
mod listen;
mod ownership;
mod presence;
pub(crate) mod ptysize;

pub(crate) use agentfiles::peer_host_set_agent_files;
pub(crate) use agentwork::{is_arriving as code_is_arriving, FEATURE as CODE_FEATURE};

pub(crate) use ownership::push_control;

pub(crate) use guest::serve_relayed;
pub(crate) use guestlink::{drain, Arrivals, GuestLink, Incoming};

const DEFAULT_PORT: u16 = 8766; // mobile owns 8765
const POLL: Duration = Duration::from_millis(25); // outbound cadence while frames keep coming
/// How long frames go out at once after a frame whose answer comes from another
/// thread (a range read, an upload, a terminal's echo), instead of waiting out
/// POLL behind output already streaming: at POLL that added tens of ms to every
/// one of the hundreds of requests a video makes. Pings, acks and polls don't.
pub(crate) const QUICK_FOR: Duration = Duration::from_millis(300);
/// A keystroke's echo is queued within a few ms (the terminal flushes after 4).
const ECHO_WITHIN: Duration = Duration::from_millis(10);

thread_local! {
    // Set on the socket thread while it hands a frame's answer to another one:
    // how long the answer may take to be queued.
    static ANSWER_SOON: std::cell::Cell<Option<Duration>> = const { std::cell::Cell::new(None) };
}

fn answer_soon(within: Duration) {
    ANSWER_SOON.with(|c| c.set(Some(c.get().map_or(within, |d| d.max(within)))));
}
const AUTH_TIMEOUT: Duration = Duration::from_secs(20);
const OUT_QUEUE: usize = 1024; // per-client outbound depth; overflow drops (client re-seeds)
const DISPATCH_TIMEOUT: Duration = Duration::from_secs(30); // webview-dispatch reply deadline
const AGENT_DISPATCH_TIMEOUT: Duration = Duration::from_secs(15 * 60); // ...for one running a coding agent
const REMOVE_DISPATCH_TIMEOUT: Duration = Duration::from_secs(15 * 60); // ...for deleting copies, whose cleanup scripts run first, and for the Disk space page
const TAILNET_DISPATCH_TIMEOUT: Duration = Duration::from_secs(90); // ...for a Tailscale sign-in
const SAMPLE_DISPATCH_TIMEOUT: Duration = Duration::from_secs(5 * 60); // ...for a voice's sample, whose first one downloads Kokoro's model
const INSTALL_DISPATCH_TIMEOUT: Duration = Duration::from_secs(20 * 60); // ...for installing the voice engine
const REPAINT_NUDGE: Duration = Duration::from_millis(80); // grace for a TUI to act on the nudge
const REPAINT_NUDGE_GAP: Duration = Duration::from_secs(2); // a redraw this recent is still in the next replay
pub(crate) const LAST_FRAME_GRACE: Duration = Duration::from_millis(300); // for a last frame to leave before a connection drops

/// Advertised in `ready`: this host answers `remotePair` with its own phone
/// pairing payload. A host that predates it never sends the frame's reply, so the
/// client checks for this rather than waiting out a timeout.
pub(crate) const REMOTE_PAIR_FEATURE: &str = "remotePair";

/// Every dedicated frame this host answers, sent in `ready`. A client only sends
/// a frame it sees here, so dropping one from this list silently turns that
/// feature off for every peer.
const HOST_FEATURES: &[&str] = &[
    crate::peersync::SYNC_FEATURE,
    crate::peersync::SYNC_FEATURE2,
    crate::gitbringhost::GIT_BRING_FEATURE,
    crate::gitbringhost::GIT_FOLLOW_FEATURE,
    crate::handoffhost::HANDOFF_FEATURE,
    crate::handoffhost::HANDOFF_MEMORY_FEATURE,
    crate::ignoredhost::IGNORED_SYNC_FEATURE,
    crate::gitwatchhost::GIT_WATCH_FEATURE,
    crate::porttunnel::PORT_TUNNEL_FEATURE,
    crate::hostclaude::HOST_CLAUDE_FEATURE,
    crate::peeruploadhost::FILE_UPLOAD_FEATURE,
    crate::hostfilesave::FILE_SAVE_FEATURE,
    crate::fileput::FILE_PUT_FEATURE,
    crate::mediapeer::MEDIA_RANGE_FEATURE,
    crate::mediapeer::MEDIA_AUDIO_FEATURE,
    crate::peerread::FILE_RANGE_FEATURE,
    REMOTE_PAIR_FEATURE,
    crate::peersettings::HOST_SETTINGS_FEATURE,
    crate::peersettings::ALL_HOST_SETTINGS_FEATURE,
    crate::hostfolders::HOST_FOLDERS_FEATURE,
    crate::hostfolders::HOST_FOLDER_FOLDS_FEATURE,
    crate::hostjobs::HOST_JOBS_FEATURE,
    crate::jobs::skill::FEATURE,
    crate::remote::relayed::PHONE_RELAY_FEATURE,
    crate::agent_limits_share::LIMITS_FEATURE,
    crate::tabshare::TAB_SHARE_FEATURE,
    crate::agentfiles::FEATURE,
    crate::agentexec::FEATURE,
    CODE_FEATURE,
    crate::wakeonlan::FEATURE,
    crate::worktree_start::FEATURE,
    crate::video_setup::FEATURE,
];

/// HOST_FEATURES plus those this build offers only on some platforms.
fn host_features() -> Vec<&'static str> {
    let mut features = HOST_FEATURES.to_vec();
    if crate::peerupdate::advertised() {
        features.push(crate::peerupdate::SELF_UPDATE_FEATURE);
        features.push(crate::peerupdate::REVIEW_FEATURE);
    }
    if crate::termkeep::hosting() {
        features.push(crate::termkeep::KEEPS_TERMINALS_FEATURE);
    }
    features
}

/// Global events forwarded verbatim to every authed peer as `{t:"evt", …}`. The
/// client re-emits each locally (with identifier translation) so the mirrored
/// ProjectDetail refreshes exactly as it would on the host.
const FORWARDED_EVENTS: &[&str] = &[
    "projects-changed",
    "status-changed",
    "git-changed",
    crate::gitmoved::TURN_SAVED_EVENT,
    "ports-changed",
    // An SSH project's port forwarded on its own, or not, so a Mac showing the
    // project can open it.
    "port-auto-forwarded",
    "port-forward-failed",
    "action-output",
    "action-done",
    "action-bg-output",
    "templates-changed",
    "memory-changed",
    // A command saved here, so a Mac showing one of these projects lists it again.
    "lpm-commands-changed",
    // ...or a folder closed, so that Mac shows it closed too.
    crate::lpm_commands_folds::CHANGED_EVENT,
    // An MCP server changed here, so a Mac showing these servers reads them again.
    crate::mcp_servers::CHANGED_EVENT,
    "clone-done",
    // How far a clone a Mac started here has got, keyed by the id that Mac chose.
    crate::clonerun::PROGRESS_EVENT,
    "duplicate-done",
    // A copy deleted from a Mac left something behind there.
    crate::copy_scripts::CLEANUP_FAILED_EVENT,
    // The setup of a copy here printed more than was read of it.
    crate::copy_setup::OUTPUT_EVENT,
    // A copy a Mac asked for was made there without the newest commits.
    crate::copy_pull::FAILED_EVENT,
    // A project a Mac deleted here among several stayed, and why.
    crate::projects_crud::REMOVAL_FAILED_EVENT,
    // ...or was deleted, so a Mac showing that copy opens its original.
    crate::projects_crud::REMOVED_EVENT,
    // The host's folders changed, so a Mac showing them reads them again.
    "sidebar-changed",
    // An automation here ran, changed or was read, so a Mac listing it refreshes.
    "job-status",
    "job-seen",
    // A headless host emits this instead of chiming to an empty room.
    crate::sound::STATUS_SOUND_EVENT,
    // An agent here asks to be signed in, and a Mac answers it with its login.
    crate::signin::relay_host::RELAY_EVENT,
    // The sign-in requests waiting here changed, so a Mac driving this one
    // lists them again and shows them on its card and phone.
    crate::signin::approval::REQUEST_EVENT,
    // ...and one nobody answered in time, whose notice that Mac shows too.
    crate::signin::missed::MISSED_EVENT,
    // An automation's result here couldn't be sent to where it goes.
    crate::sendto::FAILED_EVENT,
    // A mail account automations here use stopped listening, or listens again.
    crate::mail_stopped::EVENT,
    // The session an agent in a terminal reports, which is what lets a Mac's tab
    // resume that conversation after the host restarts and the terminal is gone.
    "agent-session",
    // ...and that it was quit, so that tab stops resuming it.
    crate::agentexit::ENDED_EVENT,
    // ...and the model and level it said it runs, for that tab's model button.
    crate::claude_live_model::CHANGED_EVENT,
    crate::remote::TERMINALS_CHANGED_EVENT,
    // An update here waits for work to end, and how the install that follows goes,
    // for a Mac that asked for one.
    crate::updateidle::SCHEDULED_EVENT,
    crate::peerupdate::STEP_EVENTS[0],
    crate::peerupdate::STEP_EVENTS[1],
    crate::peerupdate::STEP_EVENTS[2],
    // Keep awake changed here, so a Mac showing this machine's says so.
    crate::keepawake_session::CHANGED_EVENT,
    // Which computers share a project's heavy work, or what one of them runs, changed.
    crate::workruns::CHANGED_EVENT,
    // ...or one of those runs printed more than was read of it.
    crate::workruns::OUTPUT_EVENT,
    // Shown on the Mac as that computer's own heads-up, never forwarded again.
    crate::keepawake_headsup::HEADS_UP_EVENT,
    // This computer cleaned up its disk by itself, and what that freed.
    crate::disk::auto::DONE_EVENT,
    crate::disk::auto::LOW_EVENT,
    crate::disk::auto::CHANGED_EVENT,
    // CI on a commit pushed here, shown on the Mac as this computer's.
    crate::ci_watch::RESULT_EVENT,
    // A video of an answer in a chat here is ready, for the Mac showing the chat.
    crate::answervideo::DONE_EVENT,
    // How the videos being made here are going, for its sidebar and Gallery.
    crate::videomaking::CHANGED_EVENT,
    // A pull request a Mac asked this computer to merge once its checks pass:
    // armed, merged or stopped.
    crate::pr_merge_watch::EVENT,
    // Keep fixing until green on a project here: armed, each round, and how it ended.
    crate::ci_fix_loop::EVENT,
    // The command a terminal here runs and how it ended, for its tab on a Mac.
    crate::cmdmarks::EVENT,
    // What a coding agent prints while it generates something a paired Mac asked
    // for (aigen.rs), shown under the control that started it.
    "commit-msg-progress",
    "pr-title-progress",
    "pr-description-progress",
    "branch-name-progress",
    "merge-conflict-progress",
    "action-yaml-progress",
    "composer-transform-progress",
    "statusline-gen-progress",
    "ai-generate-output",
    crate::agent_caps::generate::PROGRESS_EVENT,
    // This machine's Claude and Codex readings, for the meters beside its
    // accounts on a paired Mac. Not re-emitted there under this name: they
    // aren't that Mac's readings.
    crate::agent_limits::CHANGED_EVENT,
    // Its account switching, for its notes and menus on a paired Mac, which
    // keeps them apart from its own.
    crate::claude_pool::CHANGED_EVENT,
    crate::claude_pool::SWITCHED_EVENT,
    // The tabs a paired Mac shared here, for its Share list and the people
    // asking to join them, whom it lets in.
    crate::tabshare::CHANGED_EVENT,
    crate::tabshare::TYPED_EVENT,
    crate::tabshare::KNOCK_EVENT,
];

// --- persisted config (~/.lpm/peer.json, shared with peerclient.rs) -----------

fn default_true() -> bool {
    true
}

fn is_zero(n: &i64) -> bool {
    *n == 0
}

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(default, rename_all = "camelCase")]
pub(crate) struct PeerDevice {
    pub id: String,
    pub name: String,
    pub token_sha256: String, // sha256(token) hex — the raw token lives only on the client
    pub slug_assigned: String,
    pub created_at: i64,
    #[serde(default)]
    pub platform: String, // "macos" / "linux"; empty for devices paired before this was sent
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub host_id: String, // the device's own hostId, so a machine paired both ways lists once; empty until a build that sends it pairs or connects
    #[serde(default, skip_serializing_if = "crate::agentfiles::Policy::is_off")]
    pub agent_files: crate::agentfiles::Policy, // what its agents may do here (agentfiles.rs); absent = nothing
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_seen: Option<i64>, // last connect or disconnect (ms), 0 = not since pairing; None = paired before this was kept (peer/lastseen.rs)
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(default, rename_all = "camelCase")]
pub(crate) struct HostConfig {
    pub enabled: bool,
    pub lan: bool, // bind 0.0.0.0 (LAN/tailnet) vs 127.0.0.1; no UI — the app always sets true, loopback-only is a manual-config escape hatch
    #[serde(default)]
    pub bind_address: String, // exact interface to listen on; overrides `lan` when set. Empty = fall back to the bool
    pub port: u16,            // 0 => DEFAULT_PORT
    pub pairing_code: String, // non-empty while an unused pairing code is outstanding
    #[serde(default, skip_serializing_if = "is_zero")]
    pub pairing_code_armed_at: i64, // when that code was made (ms), for its time limit; 0 = not known (peer/invite.rs)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub before_invite: Option<invite::BeforeInvite>, // set while cancelling that code should turn `enabled` off again (peer/invite.rs)
    pub host_id: String, // this Mac's stable peer identity, advertised over mDNS; minted on first load
    pub devices: Vec<PeerDevice>,
    pub revoked: Vec<String>, // ids of devices removed here, newest last, so one that comes back is told
}

pub(crate) const LOOPBACK: &str = "127.0.0.1";
pub(crate) const ALL_INTERFACES: &str = "0.0.0.0";

/// The address the peer server listens on.
///
/// `lan` is a bool, which only ever had two answers: this machine, or every
/// interface. That is fine on a laptop behind a router and wrong on a rented
/// server, where "every interface" includes the public one — the peer port ends
/// up on the open internet, guarded only by the pairing code and the pinned
/// certificate. `bind_address` is the way to say "this interface and no other"
/// (a tailnet address, say), and takes precedence when set. Without it the old
/// bool still decides, so existing configs keep their behaviour exactly.
pub(crate) fn bind_address(cfg: &HostConfig) -> String {
    let explicit = cfg.bind_address.trim();
    if !explicit.is_empty() {
        return explicit.to_string();
    }
    if cfg.lan {
        ALL_INTERFACES.to_string()
    } else {
        LOOPBACK.to_string()
    }
}

impl Default for HostConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            lan: false,
            bind_address: String::new(),
            port: 0,
            pairing_code: String::new(),
            pairing_code_armed_at: 0,
            before_invite: None,
            host_id: String::new(),
            devices: Vec::new(),
            revoked: Vec::new(),
        }
    }
}

/// How many removed devices a machine remembers; the oldest is forgotten first.
const REVOKED_DEVICES_MAX: usize = 64;

impl HostConfig {
    fn revoke(&mut self, id: &str) {
        if id.is_empty() || self.revoked.iter().any(|r| r == id) {
            return;
        }
        self.revoked.push(id.to_string());
        let over = self.revoked.len().saturating_sub(REVOKED_DEVICES_MAX);
        self.revoked.drain(..over);
    }
}

/// A remote Mac this Mac connects to (client role). Owned by peerclient.rs but
/// persisted here so both roles share one file. The raw `token` lives on the
/// client; the host only ever stores its hash.
#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(default, rename_all = "camelCase")]
pub(crate) struct PeerEntry {
    pub slug: String,
    pub alias: String,
    pub host: String,
    // The host's other addresses (its Tailscale one, say), tried when `host`
    // doesn't answer. Refreshed from every `ready`.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub addrs: Vec<String>,
    pub port: u16,
    pub device_id: String,
    pub token: String,
    #[serde(default)]
    pub host_id: String, // the remote Mac's stable peer identity, so discovery can hide an already-paired Mac
    #[serde(default)]
    pub tls_fp: Option<String>, // pinned host leaf fingerprint (hex sha256 of cert DER); None until the first authed TLS connect pins it
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub last_sync_at: i64, // millis of the last successful config sync, 0 = never
    #[serde(default)]
    pub auto_sync: bool, // keep config in sync automatically (Phase 4); old peer.json loads as false
    #[serde(default)]
    pub auto_sync_at: i64, // millis of the last time someone chose `auto_sync`, on either machine; 0 = nobody has (peerclient/syncswitch.rs)
    #[serde(default)]
    pub platform: String, // the remote's "macos" / "linux" / "windows". Empty until its next connect re-reports it
    #[serde(default)]
    pub headless: Option<bool>, // the remote's `hostHeadless`: nobody is at it (a Linux host). None = a build that predates it, where Linux always meant a host
    #[serde(skip_serializing_if = "Option::is_none")]
    pub time_zone: Option<crate::hosttimezone::TimeZone>, // the clock its automations follow. None until a build that reports it connects
    #[serde(default)]
    pub ssh: crate::peertunnel::SshTarget, // set => reach this peer by forwarding `port` over SSH instead of dialling `host` directly
    #[serde(default)]
    pub version: String, // what the remote reports running; re-read on every connect. Empty = a build that predates this
    #[serde(default)]
    pub phone_server_id: String, // the `serverId` the remote gives phones, so a phone can tell whether it already has this machine. Empty until a build that reports it connects
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub wake: Vec<Value>, // the network cards it can be woken through, as it last said (wakeonlan.rs)
}

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(default)]
pub(crate) struct PeerConfig {
    pub host: HostConfig,
    pub peers: Vec<PeerEntry>,
    // Tabs other people shared with this machine (peerclient/share.rs).
    pub joined: Vec<crate::peerclient::JoinedShare>,
    // Machines removed here that haven't heard so yet (peerclient/removal.rs).
    pub forgets: Vec<crate::peerclient::PendingForget>,
}

pub(crate) type SharedConfig = Arc<Mutex<PeerConfig>>;

pub(crate) fn effective_port(p: u16) -> u16 {
    if p == 0 {
        DEFAULT_PORT
    } else {
        p
    }
}

#[cfg(test)]
pub(crate) static TEST_CONFIG_PATH: Mutex<Option<std::path::PathBuf>> = Mutex::new(None);

// Serializes tests that share the single TEST_CONFIG_PATH slot (cargo runs tests
// in parallel; save_config writes go to whichever path is currently installed).
#[cfg(test)]
pub(crate) static TEST_CFG_GUARD: Mutex<()> = Mutex::new(());

fn config_path() -> std::path::PathBuf {
    #[cfg(test)]
    if let Some(p) = TEST_CONFIG_PATH.lock().unwrap().clone() {
        return p;
    }
    config::lpm_dir().join("peer.json")
}

pub(crate) fn load_config() -> PeerConfig {
    match std::fs::read(config_path()) {
        Ok(b) => serde_json::from_slice(&b).unwrap_or_default(),
        Err(_) => PeerConfig::default(),
    }
}

pub(crate) fn save_config(cfg: &PeerConfig) -> Result<(), String> {
    std::fs::create_dir_all(config::lpm_dir()).map_err(|e| e.to_string())?;
    let data = serde_json::to_vec_pretty(cfg).map_err(|e| e.to_string())?;
    // peer.json holds raw device tokens — Exact(0o600) so the temp never exists
    // at a wider mode and the file stays 0600 even on first creation.
    crate::fsatomic::write(&config_path(), &data, crate::fsatomic::Mode::Exact(0o600))
        .map_err(|e| e.to_string())
}

// --- shared state -------------------------------------------------------------

struct Conn {
    tx: SyncSender<String>,
    subs: Arc<Mutex<HashSet<String>>>,
    device_id: String,
    // An event didn't fit in the full out-queue. Events carry no offsets to
    // repair from, so once the queue drains the client is told to re-list.
    missed_event: Arc<AtomicBool>,
    // Someone a tab was shared with (peer/guest.rs): its terminal's output and
    // nothing else, so no event and no frame meant for a paired machine.
    guest: bool,
}

/// A command routed to the host webview, awaiting `peer_dispatch_reply`. Holds the
/// originating connection's out-queue and the client's own reqId so the reply is
/// delivered back to the right client under the id it used.
struct PendingDispatch {
    out: SyncSender<String>,
    client_req: Value,
    deadline: Instant,
}

/// The user's decision on a pending tap-to-approve pairing request.
struct PairDecision {
    accept: bool,
    reciprocal: bool,
}

/// An outstanding tap-to-approve pairing request (a Mac that discovered this one
/// on the LAN and asked to pair without an invite). The connection thread owns the
/// receiving half of `decision`; `peer_host_respond_pairing` sends the user's
/// Accept/Deny + reciprocal choice through it, matched by `id`.
struct PendingPair {
    id: String,
    name: String,
    sas: String, // 6-digit short-authentication string shown on both Macs
    decision: SyncSender<PairDecision>,
}

/// A terminal's latest repaint nudge.
struct Nudge {
    began: Instant,
    pending: Option<u64>, // its token while it still owes the restore
}

struct HostInner {
    config: SharedConfig,
    clients: Mutex<HashMap<u64, Conn>>,
    rings: PtyRings,
    // Each terminal's latest repaint nudge — see `nudge_repaint`. At most one in
    // flight per terminal, and none again until that one is REPAINT_NUDGE_GAP old.
    nudges: Mutex<HashMap<String, Nudge>>,
    pending: Mutex<HashMap<u64, PendingDispatch>>,
    pair_requests: Mutex<Vec<PendingPair>>,
    next_id: AtomicU64,
    next_nudge: AtomicU64,
    next_dispatch: AtomicU64,
    generation: AtomicU64,
    enabled: AtomicBool, // mirror of config.host.enabled
    sharing: AtomicBool, // a tab here is shared (tabshare.rs)
    // Paired machines or a shared tab's guests may connect (peer/listen.rs);
    // checked on the pty tee hot path.
    listening: AtomicBool,
    guests_only: AtomicBool,
    running: AtomicBool, // a listener is currently bound
    // What the listener was last started for (peer/listen.rs `target`).
    applied: Mutex<Option<(listen::Listen, u16)>>,
    presence: presence::Presence,
}

#[derive(Clone)]
pub struct PeerHub {
    inner: Arc<HostInner>,
}

impl Default for PeerHub {
    fn default() -> Self {
        Self::new(Arc::new(Mutex::new(PeerConfig::default())))
    }
}

impl PeerHub {
    pub fn new(config: SharedConfig) -> Self {
        PeerHub {
            inner: Arc::new(HostInner {
                config,
                clients: Mutex::new(HashMap::new()),
                rings: PtyRings::default(),
                nudges: Mutex::new(HashMap::new()),
                pending: Mutex::new(HashMap::new()),
                pair_requests: Mutex::new(Vec::new()),
                next_id: AtomicU64::new(0),
                next_nudge: AtomicU64::new(0),
                next_dispatch: AtomicU64::new(0),
                generation: AtomicU64::new(0),
                enabled: AtomicBool::new(false),
                sharing: AtomicBool::new(false),
                listening: AtomicBool::new(false),
                guests_only: AtomicBool::new(false),
                running: AtomicBool::new(false),
                applied: Mutex::new(None),
                presence: Default::default(),
            }),
        }
    }

    /// The shared config lock, so peerclient.rs mutates the same in-memory copy.
    pub fn config_arc(&self) -> SharedConfig {
        self.inner.config.clone()
    }

    fn host_config(&self) -> HostConfig {
        self.inner.config.lock().unwrap().host.clone()
    }

    /// Send `frame` to every connection of the paired Mac `device_id`; false when
    /// it has none, or none with room for it.
    pub(crate) fn send_to_device(&self, device_id: &str, frame: &str) -> bool {
        let clients = self.inner.clients.lock().unwrap();
        let mut sent = false;
        for c in clients
            .values()
            .filter(|c| !c.guest && c.device_id == device_id)
        {
            sent |= c.tx.try_send(frame.to_string()).is_ok();
        }
        sent
    }

    /// Everyone elsewhere showing terminal `id`: paired machines and shared-tab guests.
    fn viewers(&self, id: &str) -> Vec<SyncSender<String>> {
        let clients = self.inner.clients.lock().unwrap();
        clients
            .values()
            .filter(|c| c.subs.lock().unwrap().contains(id))
            .map(|c| c.tx.clone())
            .collect()
    }

    pub(crate) fn host_id(&self) -> String {
        self.inner.config.lock().unwrap().host.host_id.clone()
    }

    /// Register a new tap-to-approve pairing request, returning its id, the
    /// human-verified SAS, and the receiver the connection thread parks on. None
    /// while as many are already waiting as the screen should hold.
    fn begin_pair_request(
        &self,
        name: &str,
    ) -> Option<(String, String, mpsc::Receiver<PairDecision>)> {
        let mut requests = self.inner.pair_requests.lock().unwrap();
        if requests.len() >= MAX_PAIR_REQUESTS {
            return None;
        }
        let id = uuid::Uuid::new_v4().to_string();
        let sas = gen_sas();
        let (tx, rx) = mpsc::sync_channel::<PairDecision>(1);
        requests.push(PendingPair {
            id: id.clone(),
            name: name.chars().take(64).collect(),
            sas: sas.clone(),
            decision: tx,
        });
        Some((id, sas, rx))
    }

    /// Deliver the user's decision to the waiting connection thread and clear the
    /// pending slot. No-op if the request already resolved (timeout / hang-up).
    fn resolve_pair_request(&self, id: &str, accept: bool, reciprocal: bool) {
        let mut reqs = self.inner.pair_requests.lock().unwrap();
        if let Some(pos) = reqs.iter().position(|p| p.id == id) {
            let p = reqs.remove(pos);
            let _ = p.decision.try_send(PairDecision { accept, reciprocal });
        }
    }

    /// Drop a pending request (idempotent teardown for the timeout / requester-
    /// disconnect endings).
    fn remove_pair_request(&self, id: &str) {
        self.inner
            .pair_requests
            .lock()
            .unwrap()
            .retain(|p| p.id != id);
    }

    fn device_exists(&self, id: &str) -> bool {
        self.inner
            .config
            .lock()
            .unwrap()
            .host
            .devices
            .iter()
            .any(|d| d.id == id)
    }

    fn device_revoked(&self, id: &str) -> bool {
        !id.is_empty()
            && self
                .inner
                .config
                .lock()
                .unwrap()
                .host
                .revoked
                .iter()
                .any(|r| r == id)
    }

    fn device_name(&self, id: &str) -> String {
        self.inner
            .config
            .lock()
            .unwrap()
            .host
            .devices
            .iter()
            .find(|d| d.id == id)
            .map(|d| d.name.clone())
            .filter(|n| !n.is_empty())
            .unwrap_or_else(|| "Mac".to_string())
    }

    /// Subscribe a connection to a terminal's live output and read where that
    /// output has got to, as one step. Returns the bytes the peer must apply, the
    /// stream offset they end at, and whether it has to clear its screen first.
    ///
    /// The two halves are locked together because `tee_output` locks the same
    /// pair together: a chunk appended between the subscribe and the read would
    /// otherwise reach the peer twice — inside the resume slice and again as live
    /// output. Subscribing after the read instead would trade the duplicate for a
    /// dropped chunk, which a viewer resuming by offset can never notice.
    ///
    /// None, subscribing nothing, when `alive` says the terminal is gone. Asked
    /// under the rings, which `tee_exit` holds while it reads who to tell about an
    /// exit — and a terminal leaves pty's map before that — so a viewer is either
    /// subscribed in time to hear of the exit or finds the terminal gone here.
    ///
    /// Nothing before stream offset `floor` is handed out.
    fn ring_attach(
        &self,
        subs: &Mutex<HashSet<String>>,
        id: &str,
        from: Option<u64>,
        floor: u64,
        alive: impl FnOnce() -> bool,
    ) -> Option<(String, u64, bool)> {
        let rings = self.inner.rings.locked();
        if !alive() {
            return None;
        }
        subs.lock().unwrap().insert(id.to_string());
        let from = from.filter(|f| *f >= floor);
        Some(match from.and_then(|f| rings.since(id, f)) {
            Some((data, off)) => (data, off, false),
            None => {
                let (data, off) = rings.seed(id, floor);
                (data, off, true)
            }
        })
    }

    /// Where `id`'s output stream has got to.
    pub(crate) fn ring_offset(&self, id: &str) -> u64 {
        self.inner.rings.locked().total(id)
    }

    fn drop_ring(&self, id: &str) {
        self.inner.rings.drop_ring(id);
    }
}

// --- output tee (called from pty::flush / exit, alongside the mobile tee) -----

/// Whether this machine takes peer connections, and so may be handed a phone
/// another Mac relays here.
pub(crate) fn hosting(app: &AppHandle) -> bool {
    app.try_state::<PeerHub>()
        .is_some_and(|hub| hub.inner.enabled.load(Ordering::Relaxed))
}

/// Append a PTY output chunk to the peer ring and fan it out to subscribed peers.
/// A no-op when nobody may connect. Never blocks the reader.
pub fn tee_output(app: &AppHandle, id: &str, _project: &str, text: &str) {
    let Some(hub) = app.try_state::<PeerHub>() else {
        return;
    };
    if !hub.inner.listening.load(Ordering::Relaxed) {
        return;
    }
    // Appending and taking the list of viewers to hand this chunk to are one
    // step, against `ring_attach` doing its subscribe and read as one: whichever
    // gets the rings first, a peer joining right now either finds this chunk in
    // what it is handed or receives it live, never both.
    //
    // Encoding the frame and sending it run after the rings are released — every
    // terminal on this host shares the one lock, so nothing that scales with the
    // size of a chunk belongs under it. A peer that subscribes in between is not
    // on the list — it can only have taken the rings after this push, so the
    // chunk is already in what it was handed — and one that was on it still gets
    // the chunk, just fractionally later. Order holds because one terminal has
    // one flush thread (pty::flush), so this is its only sender.
    let (off, viewers) = {
        let mut rings = hub.inner.rings.locked();
        (rings.push(id, text), hub.viewers(id))
    };
    if viewers.is_empty() {
        return;
    }
    // `off` positions the chunk in the terminal's byte stream: the peer tracks it
    // so a connection that drops can be resumed from exactly where its screen
    // stopped, instead of being rebuilt from a replay.
    let payload = json!({ "t": "o", "id": id, "d": text, "off": off }).to_string();
    for tx in viewers {
        let _ = tx.try_send(payload.clone());
    }
}

/// Tell subscribed peers a terminal exited and free its ring and nudge.
pub fn tee_exit(app: &AppHandle, id: &str, code: i32) {
    crate::tabshare::terminal_ended(app, id);
    let Some(hub) = app.try_state::<PeerHub>() else {
        return;
    };
    hub.inner.nudges.lock().unwrap().remove(id);
    if !hub.inner.listening.load(Ordering::Relaxed) {
        return;
    }
    let payload = json!({ "t": "exit", "id": id, "code": code }).to_string();
    // Read under the rings, against `ring_attach` checking the terminal is alive
    // and subscribing as one step.
    let viewers = {
        let _rings = hub.inner.rings.locked();
        hub.viewers(id)
    };
    for tx in viewers {
        let _ = tx.try_send(payload.clone());
    }
    hub.drop_ring(id);
}

/// The answer to a `sub` for a terminal this host doesn't have — after a
/// restart, every terminal the Mac still shows. Shaped as an exit so a Mac that
/// predates `gone` still stops waiting on it.
fn gone_frame(id: &str) -> Value {
    json!({ "t": "exit", "id": id, "code": -1, "gone": true })
}

fn seed_frame(app: &AppHandle, id: &str, data: &str, off: u64, reset: bool) -> Value {
    let (cols, rows) = pty::remote_dims(&app.state::<pty::PtyState>(), id).unwrap_or((0, 0));
    json!({ "t": "seed", "id": id, "d": data, "off": off, "reset": reset,
        "cols": cols, "rows": rows })
}

fn terminal_alive(app: &AppHandle, id: &str) -> bool {
    pty::session_exists(&app.state::<pty::PtyState>(), id)
}

/// Make a full-screen program redraw itself after a peer was seeded with a
/// replay. The replay only approximates the screen the program thinks it owns,
/// and an unchanged winsize raises no SIGWINCH, so nothing else would prompt a
/// redraw until the user resizes. These terminals are plain PTYs — pty.rs scrubs
/// TMUX from their environment precisely so they are not panes — so there is no
/// `refresh-client` lever; a winsize change is the only one.
///
/// Grow by a row, then restore once the program has had time to notice. Growing
/// first never pushes content out of the emulator, and the restore fires only
/// while the nudge is still the standing one and the terminal is still at exactly
/// the size it set. A viewer asserting its own fit in the meantime (the usual
/// case: a resize follows the sub immediately) retires the token, which is what
/// makes that case safe on its own — a viewer that asks for exactly the grown
/// size is indistinguishable from our own nudge, and only its cancel says
/// otherwise. The geometry covers what has no such hook: a paired phone drives
/// the same PTY through remote.rs, and its size is left standing.
///
/// One at a time per terminal. A nudge already in flight holds the true pre-nudge
/// size and still owes its restore, which is itself a winsize change and so
/// redraws for this peer too; starting a second one here would read the
/// already-grown geometry as its baseline and leave the terminal a row taller
/// than it began, for good. For the same reason the restore lands before the
/// nudge is let go, and the next one reads its baseline only once it is.
///
/// And none again within REPAINT_NUDGE_GAP: the redraw the last one prompted is
/// still in the tail a seed replays, and a peer re-subscribing on a loop — a guest
/// only allowed to watch, say — would otherwise keep the program redrawing.
fn nudge_repaint(hub: &PeerHub, app: &AppHandle, id: &str) {
    let state = app.state::<pty::PtyState>();
    // Registered before the resize, so a viewer resize racing it is never missed.
    let (cols, rows, grown, token) = {
        let mut nudges = hub.inner.nudges.lock().unwrap();
        if nudges
            .get(id)
            .is_some_and(|n| n.pending.is_some() || n.began.elapsed() < REPAINT_NUDGE_GAP)
        {
            return;
        }
        let Some((cols, rows)) = pty::remote_dims(&state, id) else {
            return;
        };
        let Some(grown) = rows.checked_add(1) else {
            return;
        };
        if cols == 0 || rows == 0 {
            return;
        }
        let token = hub.inner.next_nudge.fetch_add(1, Ordering::SeqCst) + 1;
        let nudge = Nudge {
            began: Instant::now(),
            pending: Some(token),
        };
        nudges.insert(id.to_string(), nudge);
        (cols, rows, grown, token)
    };
    if pty::remote_resize(app, id, cols, grown).is_err() {
        take_nudge(&mut hub.inner.nudges.lock().unwrap(), id, token);
        return;
    }
    let (hub, app, id) = (hub.clone(), app.clone(), id.to_string());
    std::thread::spawn(move || {
        std::thread::sleep(REPAINT_NUDGE);
        let mut nudges = hub.inner.nudges.lock().unwrap();
        if !take_nudge(&mut nudges, &id, token) {
            return;
        }
        // Restore only what this nudge actually set. The token is retired by the
        // surfaces that go through peer.rs, but a paired phone drives the same
        // PTY through remote.rs and never touches it — so the geometry it asked
        // for is what stands here, and this leaves it alone.
        let state = app.state::<pty::PtyState>();
        if pty::remote_dims(&state, &id) == Some((cols, grown)) {
            let _ = pty::remote_resize(&app, &id, cols, rows);
        }
    });
}

/// Claim the pending nudge for `id` if it is still `token`'s, clearing it. False
/// means a viewer asserted its own geometry in the meantime — retiring this nudge,
/// and possibly leaving a later one in its place — so this one must leave the
/// terminal alone.
fn take_nudge(nudges: &mut HashMap<String, Nudge>, id: &str, token: u64) -> bool {
    match nudges.get_mut(id) {
        Some(nudge) if nudge.pending == Some(token) => {
            nudge.pending = None;
            true
        }
        _ => false,
    }
}

/// Retire any pending nudge for `id`: the viewer has stated the size it wants,
/// which supersedes ours whatever it happens to be.
fn cancel_nudge(app: &AppHandle, id: &str) {
    if let Some(hub) = app.try_state::<PeerHub>() {
        if let Some(nudge) = hub.inner.nudges.lock().unwrap().get_mut(id) {
            nudge.pending = None;
        }
    }
}

pub(crate) fn send_to_device(app: &AppHandle, device_id: &str, frame: &str) -> bool {
    app.state::<PeerHub>().send_to_device(device_id, frame)
}

/// Whether a paired machine is connected here now.
pub(crate) fn paired_connected(app: &AppHandle) -> bool {
    app.try_state::<PeerHub>()
        .is_some_and(|hub| hub.inner.clients.lock().unwrap().values().any(|c| !c.guest))
}

/// The machines that connect to this one, by hostId, with their names and
/// whether each is connected now. One paired before hostIds were sent has none
/// and is left out.
pub(crate) fn paired_devices(app: &AppHandle) -> Vec<(String, String, bool)> {
    let Some(hub) = app.try_state::<PeerHub>() else {
        return Vec::new();
    };
    let devices = hub.inner.config.lock().unwrap().host.devices.clone();
    let clients = hub.inner.clients.lock().unwrap();
    devices
        .into_iter()
        .filter(|d| !d.host_id.is_empty())
        .map(|d| {
            let connected = clients.values().any(|c| !c.guest && c.device_id == d.id);
            (d.host_id, d.name, connected)
        })
        .collect()
}

/// True when there was a paired machine connected to send it to.
fn broadcast(hub: &PeerHub, val: Value) -> bool {
    let payload = val.to_string();
    let clients = hub.inner.clients.lock().unwrap();
    let mut any = false;
    for c in clients.values().filter(|c| !c.guest) {
        any = true;
        if let Err(TrySendError::Full(_)) = c.tx.try_send(payload.clone()) {
            c.missed_event.store(true, Ordering::Relaxed);
        }
    }
    any
}

/// Sent after events were dropped: a project list change makes every client
/// window list again, which brings back whatever the lost events said.
fn missed_events_frame() -> String {
    json!({ "t": "evt", "name": "projects-changed", "payload": Value::Null }).to_string()
}

// --- lifecycle ----------------------------------------------------------------

/// Install event forwarders and start the server if enabled. The shared config is
/// loaded once by lib.rs before both hubs start.
pub fn start(hub: PeerHub, app: AppHandle) {
    ensure_host_id(&hub);
    invite::expire_in_time(&app, &hub);
    install_forwarders(&hub, &app);
    spawn_dispatch_reaper(hub.clone(), app.clone());
    apply(&hub, &app);
}

/// Mint and persist this Mac's stable peer identity on first run (empty on an old
/// peer.json). Lazy: only writes when it actually assigns one.
fn ensure_host_id(hub: &PeerHub) {
    let mut cfg = hub.inner.config.lock().unwrap();
    if cfg.host.host_id.is_empty() {
        cfg.host.host_id = uuid::Uuid::new_v4().to_string();
        let snapshot = cfg.clone();
        drop(cfg);
        let _ = save_config(&snapshot);
    }
}

/// (Re)start or stop the listener to match the current config. Bumping the
/// generation retires any previous accept loop and connection threads.
pub fn apply(hub: &PeerHub, app: &AppHandle) {
    let cfg = hub.host_config();
    let sharing = hub.inner.sharing.load(Ordering::SeqCst);
    // A restart drops every machine connected now, so a listener already up for
    // exactly this is left alone: arming an invite, for one, changes nothing it
    // listens on, since the code is read when a pair arrives.
    let target = listen::target(&cfg, sharing);
    let last = std::mem::replace(&mut *hub.inner.applied.lock().unwrap(), target.clone());
    if last == target && hub.inner.running.load(Ordering::Relaxed) {
        return;
    }
    let generation = hub.inner.generation.fetch_add(1, Ordering::SeqCst) + 1;
    wake_conns(hub, None);
    let plan = target.map(|(plan, _)| plan);
    hub.inner.enabled.store(cfg.enabled, Ordering::Relaxed);
    sync_keep_awake(hub);
    hub.inner
        .guests_only
        .store(plan.as_ref().is_some_and(|p| !p.paired), Ordering::Relaxed);
    // Terminals keep running while nobody may connect, but `tee_output` returns
    // early, so their output goes unrecorded. Either edge of that gap leaves the
    // rings holding offsets with missing bytes behind them: retire every offset
    // handed out so far, so a peer that comes back with one is refused a resume
    // and reseeded instead of being handed a slice with a silent hole in front.
    let listening = plan.is_some();
    if hub.inner.listening.swap(listening, Ordering::Relaxed) != listening {
        hub.inner.rings.invalidate_all();
    }
    let Some(plan) = plan else {
        hub.inner.running.store(false, Ordering::Relaxed);
        crate::mdns::withdraw_peer();
        crate::tailnet::set_forward(crate::tailnet::Service::Peer, None);
        return;
    };
    let bind = plan.bind;
    let port = effective_port(cfg.port);
    let addr = format!("{bind}:{port}");
    // Only paired machines look for this one; a guest has the invite's addresses.
    let advertise = plan.paired && bind != LOOPBACK;
    crate::tailnet::set_forward(crate::tailnet::Service::Peer, None);
    let host_id = cfg.host_id.clone();
    let (hub, app) = (hub.clone(), app.clone());
    std::thread::spawn(move || {
        let mut tries = 0;
        let listener = loop {
            if hub.inner.generation.load(Ordering::SeqCst) != generation {
                return;
            }
            if let Ok(l) = TcpListener::bind(&addr) {
                break l;
            }
            tries += 1;
            if tries == hostport::QUICK_BINDS {
                eprintln!("warning: peer host server could not bind {addr}, still trying");
                hub.inner.running.store(false, Ordering::Relaxed);
                crate::mdns::withdraw_peer();
                let _ = app.emit("peer-state-changed", ());
            }
            std::thread::sleep(hostport::bind_pause(tries));
        };
        // A newer apply() may have superseded us between binding and here; it has
        // already run its own advertise/withdraw, so re-advertising now would point
        // a Bonjour record at a listener the accept loop abandons on its first
        // generation check. Bail without touching mDNS.
        if hub.inner.generation.load(Ordering::SeqCst) != generation {
            return;
        }
        let _ = listener.set_nonblocking(true);
        hub.inner.running.store(true, Ordering::Relaxed);
        let _ = app.emit("peer-state-changed", ());
        if advertise {
            crate::mdns::advertise_peer(crate::mdns::AdParams {
                server_id: host_id,
                server_name: machine_name(),
                port,
                dev: cfg!(debug_assertions),
            });
        } else {
            crate::mdns::withdraw_peer();
        }
        // A host bound to one interface was kept off the others on purpose, the
        // tailnet included.
        if bind == ALL_INTERFACES {
            if let Some((forwarded, local)) = crate::tailnet::forward_listener() {
                crate::tailnet::set_forward(
                    crate::tailnet::Service::Peer,
                    Some(crate::tailnet::Forward {
                        tailnet: port,
                        local,
                    }),
                );
                let (hub, app) = (hub.clone(), app.clone());
                std::thread::spawn(move || accept_loop(forwarded, hub, app, generation));
            }
        }
        accept_loop(listener, hub, app, generation);
    });
}

/// Tell keep-awake whether other computers may reach this machine. Serialized
/// like remote.rs's, so the last caller to run applies the latest config.
fn sync_keep_awake(hub: &PeerHub) {
    static SYNC: Mutex<()> = Mutex::new(());
    let _turn = SYNC.lock().unwrap();
    crate::keepawake::set_for_computers(hub.host_config().enabled);
}

/// Signal a clean shutdown (app exit). Retires threads and drops clients.
pub fn stop(hub: &PeerHub) {
    lastseen::save_connected(hub);
    hub.inner.generation.fetch_add(1, Ordering::SeqCst);
    hub.inner.enabled.store(false, Ordering::Relaxed);
    hub.inner.listening.store(false, Ordering::Relaxed);
    hub.inner.guests_only.store(false, Ordering::Relaxed);
    hub.inner.running.store(false, Ordering::Relaxed);
    wake_conns(hub, None);
    hub.inner.clients.lock().unwrap().clear();
    crate::mdns::withdraw_peer();
}

/// Wake the connection loops of `device`, or of every connection, so a
/// retirement or a removal reaches them now rather than on their next idle tick.
fn wake_conns(hub: &PeerHub, device: Option<&str>) {
    for c in hub.inner.clients.lock().unwrap().values() {
        if device.is_none_or(|d| c.device_id == d) {
            let _ = c.tx.try_send(WAKE);
        }
    }
}

/// A tab here started or stopped being shared (tabshare.rs): its guests need the
/// listener even while Allow control is off.
pub(crate) fn set_sharing(app: &AppHandle, sharing: bool) {
    let Some(hub) = app.try_state::<PeerHub>() else {
        return;
    };
    if hub.inner.sharing.swap(sharing, Ordering::SeqCst) == sharing {
        return;
    }
    let cfg = hub.host_config();
    if listen::plan(&cfg, !sharing) == listen::plan(&cfg, sharing) {
        return;
    }
    apply(&hub, app);
    let _ = app.emit("peer-state-changed", ());
}

fn accept_loop(listener: TcpListener, hub: PeerHub, app: AppHandle, generation: u64) {
    loop {
        if hub.inner.generation.load(Ordering::SeqCst) != generation {
            return;
        }
        match listener.accept() {
            Ok((stream, _)) => {
                // The listener is non-blocking so accept() can poll the
                // generation; on macOS the accepted socket inherits O_NONBLOCK,
                // which makes set_read_timeout a no-op. Force it back to blocking.
                let _ = stream.set_nonblocking(false);
                let (hub, app) = (hub.clone(), app.clone());
                std::thread::spawn(move || handle_conn(stream, hub, app, generation));
            }
            Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(200));
            }
            Err(_) => std::thread::sleep(Duration::from_millis(200)),
        }
    }
}

/// One peer connection's transport. The listener accepts both this build's
/// TLS-wrapped clients and, transitionally, the plaintext clients of pre-Phase-3
/// builds — picked per connection by peeking the first byte. Everything above the
/// stream (WebSocket handshake, Origin refusal, auth, frames) is identical on
/// both; a single concrete type keeps `WebSocket<T>` monomorphic per conn thread.
enum PeerStream {
    Plain(TcpStream),
    Tls(Box<rustls::StreamOwned<rustls::ServerConnection, TcpStream>>),
}

impl PeerStream {
    /// The underlying TCP socket — for read-timeout tuning on either variant.
    fn tcp(&self) -> &TcpStream {
        match self {
            PeerStream::Plain(s) => s,
            PeerStream::Tls(t) => t.get_ref(),
        }
    }
}

impl Read for PeerStream {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        match self {
            PeerStream::Plain(s) => s.read(buf),
            PeerStream::Tls(t) => t.read(buf),
        }
    }
}

impl Write for PeerStream {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        match self {
            PeerStream::Plain(s) => s.write(buf),
            PeerStream::Tls(t) => t.write(buf),
        }
    }
    fn flush(&mut self) -> io::Result<()> {
        match self {
            PeerStream::Plain(s) => s.flush(),
            PeerStream::Tls(t) => t.flush(),
        }
    }
}

type ConnWs = WebSocket<PeerStream>;

fn accept_ws(stream: TcpStream) -> Option<ConnWs> {
    let _ = stream.set_nodelay(true);
    let _ = stream.set_read_timeout(Some(AUTH_TIMEOUT));
    // Peek one byte to choose the transport: 0x16 is a TLS ClientHello (this
    // build); anything else is a legacy plaintext WebSocket upgrade (`GET …`). The
    // byte stays buffered in the socket for the handshake that follows. This is the
    // transitional acceptor — a future build can drop the plaintext branch.
    let mut first = [0u8; 1];
    let inner = match stream.peek(&mut first) {
        Ok(0) | Err(_) => return None,
        Ok(_) if crate::peertls::sniff_is_tls(first[0]) => {
            let conn = rustls::ServerConnection::new(crate::remotetls::server_config()).ok()?;
            PeerStream::Tls(Box::new(rustls::StreamOwned::new(conn, stream)))
        }
        Ok(_) => PeerStream::Plain(stream),
    };
    // Refuse any handshake that carries an Origin header. The native peer client
    // never sends one; a browser always does — so this rejects DNS-rebinding /
    // drive-by JavaScript trying to reach the pairing endpoint on a LAN-bound
    // socket, without affecting the real client.
    let refuse_browsers = |req: &Request, resp: Response| {
        if req.headers().contains_key("origin") {
            let mut deny = ErrorResponse::new(Some("origin not allowed".to_string()));
            *deny.status_mut() = tungstenite::http::StatusCode::FORBIDDEN;
            return Err(deny);
        }
        Ok(resp)
    };
    accept_hdr_with_config(inner, refuse_browsers, crate::wslimit::signing_in()).ok()
}

/// Stop the commands `conn_id`'s agents were running here, and let the next one
/// waiting have the turn it held.
fn end_agent_work(conn_id: u64) {
    agentexec::drop_conn(conn_id);
    agentwork::drop_conn(conn_id);
    agentturn::drop_conn(conn_id);
}

fn handle_conn(stream: TcpStream, hub: PeerHub, app: AppHandle, generation: u64) {
    let Some(mut ws) = accept_ws(stream) else {
        return;
    };
    let session = authenticate(&mut ws, &hub, &app);
    if session.is_some() {
        crate::wslimit::signed_in(&mut ws);
    }
    let device_id = match session {
        Some(Session::Device(id)) => id,
        Some(Session::Guest(session)) => return guest::serve(ws, hub, app, session, generation),
        None => {
            let _ = ws.close(None);
            let _ = ws.flush();
            return;
        }
    };

    let (tx, rx) = mpsc::sync_channel::<String>(OUT_QUEUE);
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
    let missed_event = Arc::new(AtomicBool::new(false));
    let conn_id = hub.inner.next_id.fetch_add(1, Ordering::SeqCst) + 1;
    hub.inner.clients.lock().unwrap().insert(
        conn_id,
        Conn {
            tx,
            subs: subs.clone(),
            device_id: device_id.clone(),
            missed_event: missed_event.clone(),
            guest: false,
        },
    );
    let teller = app.clone();
    let here = presence::Here::join(&hub, conn_id, &device_id, move || {
        let _ = teller.emit(presence::CHANGED_EVENT, ());
    });
    here.carried_by(ws.get_ref().tcp());
    crate::tell_when::desktop::back(&app, &device_id);
    // The loop sleeps until a frame is queued for the machine, the machine sends
    // something (`watch`), or a second passes. What auth left buffered is read
    // first.
    let mut pace = Pace::new(POLL);
    let mut inbound = true;
    let mut woke = false;
    let mut awake = None;

    'main: loop {
        if hub.inner.generation.load(Ordering::SeqCst) != generation {
            break;
        }
        if !hub.device_exists(&device_id) {
            // Removed here: the machine drops this one from its list too, rather
            // than reconnecting to be turned away.
            if hub.device_revoked(&device_id) {
                let _ = ws.write(Message::text(revoked_frame()));
            }
            break;
        }
        if inbound || watch.arrived() {
            inbound = false;
            loop {
                let _ = ws.get_ref().tcp().set_nonblocking(true);
                let read = ws.read();
                let _ = ws.get_ref().tcp().set_nonblocking(false);
                match read {
                    Ok(msg) => {
                        here.heard();
                        if msg.is_close() {
                            break 'main;
                        }
                        if !msg.is_text() {
                            continue;
                        }
                        let Ok(txt) = msg.to_text().map(str::to_string) else {
                            continue;
                        };
                        if handle_msg(&mut ws, &txt, &hub, &app, &subs, &device_id, &out, conn_id)
                            .is_err()
                        {
                            break 'main;
                        }
                        if let Some(within) = ANSWER_SOON.with(|c| c.take()) {
                            pace.hurry(Instant::now(), within);
                        }
                    }
                    Err(WsError::Io(ref e)) if nothing_yet(e.kind()) => {
                        break;
                    }
                    Err(_) => break 'main,
                }
            }
            let _ = ws.flush();
            watch.resume();
            // Napped, this Mac would hand a terminal the machine shows its output
            // in clumps seconds apart, so it stays awake while one is on screen.
            let live = ownership::shows_any(&app, &device_id, &subs.lock().unwrap());
            if live != awake.is_some() {
                awake = live.then(crate::appnap::hold);
            }
        }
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
        if missed_event.swap(false, Ordering::Relaxed) {
            if ws.write(Message::text(missed_events_frame())).is_err() {
                break 'main;
            }
            pace.wrote();
        }
        if pace.due(Instant::now()) {
            let _ = ws.flush();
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

    hub.inner.clients.lock().unwrap().remove(&conn_id);
    drop(here);
    crate::tabshare::machine_left(&app); // what it shared here ends if no Mac comes back
    crate::agent_limits_share::drop_conn(conn_id); // stop sending it usage limits
    end_agent_work(conn_id);
    crate::gitwatchhost::drop_conn(conn_id); // stop watching folders for a gone follower
    crate::gitwatch::drop_conn(&app, conn_id); // and the projects its review panes watched
    crate::peerlogwatch::drop_conn(conn_id); // and the service logs its windows showed
    crate::porttunnel::drop_host_conn(conn_id); // close the streams it had open here
    crate::remote::relayed::drop_conn(conn_id); // end the phones it was carrying here
    ownership::link_ended(&hub, &app, &device_id);
    let _ = ws.close(None);
    let _ = ws.flush();
}

// --- auth / pairing -----------------------------------------------------------

enum Session {
    Device(String),
    Guest(crate::tabshare::GuestSession),
}

fn authenticate(ws: &mut ConnWs, hub: &PeerHub, app: &AppHandle) -> Option<Session> {
    let txt = loop {
        match ws.read() {
            Ok(m) if m.is_text() => break m.to_text().ok()?.to_string(),
            Ok(m) if m.is_close() => return None,
            Ok(_) => continue,
            Err(_) => return None,
        }
    };
    let v: Value = serde_json::from_str(&txt).ok()?;
    let guests_only = hub.inner.guests_only.load(Ordering::Relaxed);
    match v.get("t").and_then(Value::as_str) {
        // This machine's own invite, pasted here: refused before the code is
        // spent, so it still works on the machine it was meant for.
        Some("pair" | "pairRequest") if is_own(hub, &v) => {
            let _ = ws.send(Message::text(
                json!({ "t": "error", "error": OWN_INVITE }).to_string(),
            ));
            None
        }
        Some("pair" | "pairRequest") if guests_only => {
            let _ = ws.send(Message::text(control_off_frame()));
            None
        }
        Some("pair") => {
            let code = v.get("code").and_then(Value::as_str).unwrap_or_default();
            let name = v.get("name").and_then(Value::as_str).unwrap_or("Mac");
            let platform = v
                .get("platform")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let replaces = v.get("replaces").and_then(Value::as_str);
            let pairs_back = v.get("pairsBack").and_then(Value::as_bool) == Some(true);
            match pair_device(hub, code, name, platform, replaces) {
                Some((id, token, slug)) => {
                    note_device_host_id(hub, &id, client_host_id(&v));
                    let _ = ws.send(Message::text(
                        json!({ "t": "paired", "deviceId": id, "token": token,
                            "slug": slug, "hostName": machine_name(), "hostId": hub.host_id(),
                            "hostPlatform": platform_id(), "hostHeadless": crate::sys::headless(),
                            "hostVersion": crate::commands_real::get_version(),
                            "reciprocal": pairs_back })
                        .to_string(),
                    ));
                    let _ = app.emit("peer-state-changed", ());
                    let _ = app.emit("peer-invite-used", json!({ "id": id }));
                    if pairs_back {
                        wait_reciprocal(ws, app);
                    }
                    Some(Session::Device(id))
                }
                None => {
                    let _ = ws.send(Message::text(
                        json!({ "t": "error", "error": "pairing rejected" }).to_string(),
                    ));
                    None
                }
            }
        }
        Some("pairRequest") => {
            let name = v.get("name").and_then(Value::as_str).unwrap_or("Mac");
            let platform = v
                .get("platform")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let replaces = v.get("replaces").and_then(Value::as_str);
            let id = handle_pair_request(ws, hub, app, name, platform, replaces)?;
            note_device_host_id(hub, &id, client_host_id(&v));
            Some(Session::Device(id))
        }
        Some("shareJoin") => {
            guest::join(ws, app, &v);
            None
        }
        Some("auth") => {
            let id = v
                .get("deviceId")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let token = v.get("token").and_then(Value::as_str).unwrap_or_default();
            let paired = check_device(hub, id, token);
            if paired && guests_only {
                let _ = ws.send(Message::text(control_off_frame()));
                None
            } else if paired {
                note_device_host_id(hub, id, client_host_id(&v));
                app.state::<crate::peerclient::PeerClientHub>()
                    .look_again(client_host_id(&v));
                // hostPlatform rides every auth, not just pairing, so a peer
                // paired before this existed learns it on its next connect.
                let _ = ws.send(Message::text(
                    crate::wakeonlan::with_wake(json!({ "t": "ready", "hostName": machine_name(),
                        "hostPlatform": platform_id(), "hostHeadless": crate::sys::headless(),
                        "hostHome": crate::config::expand_home("~"),
                        "hostTimeZone": crate::hosttimezone::here(),
                        "hostVersion": crate::commands_real::get_version(),
                        "hostUpdateChannel": crate::updatechannel::Channel::current().as_str(),
                        "updateWait": crate::updateidle::scheduled_update(),
                        "phoneServerId": crate::remote::phone_server_id(app),
                        "hostAddrs": invite_hosts(&hub.host_config()),
                        "agentFiles": agentfiles::policy_of(hub, id),
                        "autoSync": crate::peerclient::syncswitch::for_device(app, id),
                        "features": host_features() }))
                    .to_string(),
                ));
                Some(Session::Device(id.to_string()))
            } else if let Some(session) = guest::authenticate(ws, id, token) {
                Some(Session::Guest(session))
            } else {
                let _ = ws.send(Message::text(auth_refusal(hub, id)));
                None
            }
        }
        _ => None,
    }
}

/// What a paired machine, or one asking to pair, hears while only a shared tab's
/// guests may connect.
fn control_off_frame() -> String {
    json!({ "t": "error", "error": "Allow control is turned off there." }).to_string()
}

/// What a machine removed here hears, live or when it next connects.
pub(crate) const REVOKED: &str = "revoked";

/// What a machine hears when it tries to pair with itself.
const OWN_INVITE: &str = "own invite";

fn is_own(hub: &PeerHub, v: &Value) -> bool {
    let id = client_host_id(v);
    !id.is_empty() && id == hub.host_id()
}

fn revoked_frame() -> String {
    json!({ "t": "error", "error": REVOKED }).to_string()
}

/// Why `auth` failed: `revoked` when this machine removed the device, so the
/// other one drops it from its own list; `unauthorized` for any other.
fn auth_refusal(hub: &PeerHub, id: &str) -> String {
    if hub.device_revoked(id) {
        revoked_frame()
    } else {
        json!({ "t": "error", "error": "unauthorized" }).to_string()
    }
}

fn normalize_code(s: &str) -> String {
    s.chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect::<String>()
        .to_uppercase()
}

/// Mint and persist a new device (token, slug) for `name`, returning
/// (id, token, slug). Shared by both pairing paths; unlike `pair_device` it never
/// touches `pairing_code` — a tap-to-approve pairing has no code to consume.
/// `replaces` names the record a Mac pairing again had here: it goes, and its
/// slug carries over, so that Mac replaces its entry for this one instead of
/// listing it twice. What its agents may do here carries over too: pairing again
/// must not turn back on what someone here turned off.
fn mint_device(
    hub: &PeerHub,
    name: &str,
    platform: &str,
    replaces: Option<&str>,
) -> (String, String, String) {
    let mut cfg = hub.inner.config.lock().unwrap();
    let token = gen_token();
    let previous = replaces.and_then(|id| cfg.host.devices.iter().position(|d| d.id == id));
    let (slug, agent_files) = match previous {
        Some(i) => {
            let old = cfg.host.devices.remove(i);
            (old.slug_assigned, old.agent_files)
        }
        None => (gen_slug(&cfg.host.devices), agentfiles::starting_policy()),
    };
    let device = PeerDevice {
        id: uuid::Uuid::new_v4().to_string(),
        name: name.chars().take(64).collect(),
        token_sha256: sha256_hex(token.as_bytes()),
        slug_assigned: slug.clone(),
        created_at: crate::status::now_millis(),
        platform: platform.chars().take(16).collect(),
        agent_files,
        last_seen: Some(0),
        ..Default::default()
    };
    let id = device.id.clone();
    cfg.host.devices.push(device);
    cfg.host.before_invite = None;
    let snapshot = cfg.clone();
    drop(cfg);
    let _ = save_config(&snapshot);
    (id, token, slug)
}

fn client_host_id(v: &Value) -> &str {
    v.get("hostId").and_then(Value::as_str).unwrap_or_default()
}

fn note_device_host_id(hub: &PeerHub, id: &str, host_id: &str) {
    if host_id.is_empty() {
        return;
    }
    let mut cfg = hub.inner.config.lock().unwrap();
    let Some(device) = cfg.host.devices.iter_mut().find(|d| d.id == id) else {
        return;
    };
    if device.host_id == host_id {
        return;
    }
    device.host_id = host_id.chars().take(64).collect();
    let snapshot = cfg.clone();
    drop(cfg);
    let _ = save_config(&snapshot);
}

/// This machine's stable peer identity, which it sends when it pairs with or
/// signs in to another, so that one can tell it is the same machine it reaches.
pub(crate) fn local_host_id() -> String {
    load_config().host.host_id
}

fn pair_device(
    hub: &PeerHub,
    code: &str,
    name: &str,
    platform: &str,
    replaces: Option<&str>,
) -> Option<(String, String, String)> {
    {
        let mut cfg = hub.inner.config.lock().unwrap();
        let expected = normalize_code(&cfg.host.pairing_code);
        if expected.is_empty()
            || invite::expired(&cfg.host)
            || !ct_eq(expected.as_bytes(), normalize_code(code).as_bytes())
        {
            return None;
        }
        invite::clear_code(&mut cfg.host); // single use — the next device needs a fresh code
        cfg.host.before_invite = None;
        let snapshot = cfg.clone();
        drop(cfg);
        let _ = save_config(&snapshot);
    }
    Some(mint_device(hub, name, platform, replaces))
}

const PAIR_APPROVE_WINDOW: Duration = Duration::from_secs(120);
const RECIPROCAL_WINDOW: Duration = Duration::from_secs(30);
// Each one is a dialog on this machine's screen, so nobody nearby can stack many.
const MAX_PAIR_REQUESTS: usize = 3;

/// The immediate refusal for a pair-by-approval request on a machine nobody is
/// at to approve it (a headless host), or `None` when the dialog can be shown.
fn pair_request_refusal(supported: bool) -> Option<Value> {
    if supported {
        return None;
    }
    Some(json!({
        "t": "error",
        "error": "Pairing this way needs someone at that machine to approve it. \
                  Use its pairing code instead.",
    }))
}

/// Drive a tap-to-approve pairing request: emit it to the UI, park on the user's
/// decision (staying responsive so a cancelled requester is noticed), and on
/// approval mint the device and reply `paired`. Returns the device id on success
/// so the connection promotes to an authed session, else None.
fn handle_pair_request(
    ws: &mut ConnWs,
    hub: &PeerHub,
    app: &AppHandle,
    name: &str,
    platform: &str,
    replaces: Option<&str>,
) -> Option<String> {
    if let Some(frame) = pair_request_refusal(crate::remote::pair_requests_supported()) {
        let _ = ws.send(Message::text(frame.to_string()));
        return None;
    }
    let Some((id, sas, rx)) = hub.begin_pair_request(name) else {
        let _ = ws.send(Message::text(
            json!({ "t": "error", "error": "Others are already asking to connect. Try again shortly." })
                .to_string(),
        ));
        return None;
    };
    let _ = ws.send(Message::text(
        json!({ "t": "pairPending", "sas": sas }).to_string(),
    ));
    let _ = app.emit("peer-state-changed", ());
    let _ = app.emit(
        "peer-pair-request",
        json!({ "id": id, "name": name, "sas": sas }),
    );
    if let Some(win) = app.get_window("main") {
        let _ = win.show();
        let _ = win.set_focus();
    }

    // Poll the decision channel and the socket together: a short read timeout lets
    // us notice the requester hanging up (so the pending entry is cleaned up)
    // without missing the user's Accept/Deny.
    let _ = ws
        .get_ref()
        .tcp()
        .set_read_timeout(Some(Duration::from_millis(250)));
    let deadline = Instant::now() + PAIR_APPROVE_WINDOW;
    let decision = loop {
        match rx.try_recv() {
            Ok(d) => break Some(d),
            Err(TryRecvError::Disconnected) => break None,
            Err(TryRecvError::Empty) => {}
        }
        if Instant::now() >= deadline {
            break None;
        }
        match ws.read() {
            Ok(m) if m.is_close() => {
                hub.remove_pair_request(&id);
                let _ = app.emit("peer-state-changed", ());
                return None;
            }
            Ok(_) => {}
            Err(WsError::Io(ref e))
                if e.kind() == std::io::ErrorKind::WouldBlock
                    || e.kind() == std::io::ErrorKind::TimedOut => {}
            Err(_) => {
                hub.remove_pair_request(&id);
                let _ = app.emit("peer-state-changed", ());
                return None;
            }
        }
    };
    hub.remove_pair_request(&id);
    let _ = app.emit("peer-state-changed", ());

    match decision {
        Some(d) if d.accept => {
            let (dev_id, token, slug) = mint_device(hub, name, platform, replaces);
            let _ = ws.send(Message::text(
                json!({ "t": "paired", "deviceId": dev_id, "token": token, "slug": slug,
                    "hostName": machine_name(), "hostId": hub.host_id(),
                    "hostPlatform": platform_id(), "hostHeadless": crate::sys::headless(),
                    "hostVersion": crate::commands_real::get_version(),
                    "reciprocal": d.reciprocal })
                .to_string(),
            ));
            if d.reciprocal {
                wait_reciprocal(ws, app);
            }
            Some(dev_id)
        }
        Some(_) => {
            let _ = ws.send(Message::text(
                json!({ "t": "error", "error": "pairing declined" }).to_string(),
            ));
            None
        }
        None => {
            let _ = ws.send(Message::text(
                json!({ "t": "error", "error": "pairing request timed out" }).to_string(),
            ));
            None
        }
    }
}

/// After approving with the reciprocal option, or pairing on an invite with one that
/// asked for both ways, wait briefly for the requester's `reciprocalInvite` and dial
/// it back so this Mac can also control the requester.
/// The reverse dial is handed to a background thread so the WS handshake never
/// blocks on it (and retries a few times while the requester's host finishes
/// binding).
fn wait_reciprocal(ws: &mut ConnWs, app: &AppHandle) {
    let deadline = Instant::now() + RECIPROCAL_WINDOW;
    loop {
        if Instant::now() >= deadline {
            return;
        }
        match ws.read() {
            Ok(m) if m.is_close() => return,
            Ok(m) if m.is_text() => {
                let Ok(txt) = m.to_text() else { continue };
                let Ok(v) = serde_json::from_str::<Value>(txt) else {
                    continue;
                };
                if v.get("t").and_then(Value::as_str) != Some("reciprocalInvite") {
                    continue;
                }
                let code = v
                    .get("code")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string();
                let port = v.get("port").and_then(Value::as_u64).unwrap_or(0) as u16;
                let hosts: Vec<String> = v
                    .get("hosts")
                    .and_then(Value::as_array)
                    .map(|a| {
                        a.iter()
                            .filter_map(|x| x.as_str().map(str::to_string))
                            .collect()
                    })
                    .unwrap_or_default();
                let fp = v
                    .get("fp")
                    .and_then(Value::as_str)
                    .filter(|fp| !fp.is_empty())
                    .map(str::to_string); // absent from a build before it was sent; then the first authed session pins it
                if !code.is_empty() && !hosts.is_empty() {
                    let app = app.clone();
                    std::thread::spawn(move || {
                        let hub = app.state::<crate::peerclient::PeerClientHub>();
                        for attempt in 0..6 {
                            match crate::peerclient::add_peer_blocking(
                                hub.inner(),
                                hosts.clone(),
                                port,
                                code.clone(),
                                String::new(),
                                fp.clone(),
                            ) {
                                Ok(_) => return,
                                Err(_) if attempt < 5 => {
                                    std::thread::sleep(Duration::from_millis(400))
                                }
                                Err(_) => return,
                            }
                        }
                    });
                }
                return;
            }
            Ok(_) => {}
            Err(WsError::Io(ref e))
                if e.kind() == std::io::ErrorKind::WouldBlock
                    || e.kind() == std::io::ErrorKind::TimedOut => {}
            Err(_) => return,
        }
    }
}

fn check_device(hub: &PeerHub, id: &str, token: &str) -> bool {
    if id.is_empty() || token.is_empty() {
        return false;
    }
    let want = sha256_hex(token.as_bytes());
    hub.inner
        .config
        .lock()
        .unwrap()
        .host
        .devices
        .iter()
        .any(|d| d.id == id && ct_eq(d.token_sha256.as_bytes(), want.as_bytes()))
}

// --- request dispatch ---------------------------------------------------------

fn send(ws: &mut ConnWs, val: Value) -> Result<(), ()> {
    ws.send(Message::text(val.to_string())).map_err(|_| ())
}

#[allow(clippy::too_many_arguments)]
fn handle_msg(
    ws: &mut ConnWs,
    txt: &str,
    hub: &PeerHub,
    app: &AppHandle,
    subs: &Arc<Mutex<HashSet<String>>>,
    device_id: &str,
    out: &SyncSender<String>,
    // Identifies this connection's folder watches, which live and die with it.
    conn_id: u64,
) -> Result<(), ()> {
    let v: Value = match serde_json::from_str(txt) {
        Ok(v) => v,
        Err(_) => return Ok(()),
    };
    let t = v.get("t").and_then(Value::as_str).unwrap_or_default();
    let str_field = |k: &str| v.get(k).and_then(Value::as_str).map(str::to_string);

    match t {
        "ping" => send(ws, json!({ "t": "pong" }))?,
        "pong" => {}
        "sub" => {
            if let Some(id) = str_field("id") {
                // An empty seed here would wipe the peer's copy of the screen and
                // leave it waiting on output that can never come. Nothing is
                // claimed for a terminal that doesn't exist.
                if !terminal_alive(app, &id) {
                    return send(ws, gone_frame(&id));
                }
                // A Mac subscribes every tab it holds, shown or not, so one that
                // reports what it shows through `ctl` sends `claim: false` here.
                // A Mac from before `ctl` takes control on opening, so host
                // windows flip to their placeholder. The claim runs first: its
                // broadcast is a webview emit, which has no place inside the
                // subscribe-and-read `ring_attach` holds atomic.
                if v.get("claim").and_then(Value::as_bool) != Some(false) {
                    let (owner, changed) = app
                        .state::<crate::control::ControlState>()
                        .claim(&id, ownership::owner(hub, device_id));
                    if changed {
                        crate::control::broadcast(app, &id, &Some(owner));
                    }
                }
                // A peer that still has this terminal on screen (its connection
                // dropped and came back) sends the offset it got to. Handing it
                // just that slice keeps its emulator — margins, alt buffer,
                // charset and all — intact; a replay onto a reset emulator can
                // only approximate the screen a running full-screen program
                // believes it is drawing on, and the program's next incremental
                // update then lands on stale cells. Background tabs need the
                // host's dimensions until they have a layout of their own.
                let from = v.get("from").and_then(Value::as_u64);
                let attached = hub.ring_attach(subs, &id, from, 0, || terminal_alive(app, &id));
                let Some((data, off, reset)) = attached else {
                    return send(ws, gone_frame(&id));
                };
                send(ws, seed_frame(app, &id, &data, off, reset))?;
                if reset {
                    nudge_repaint(hub, app, &id);
                }
            }
        }
        "unsub" => {
            if let Some(id) = str_field("id") {
                subs.lock().unwrap().remove(&id);
                let (owner, changed) = app
                    .state::<crate::control::ControlState>()
                    .unpresent(&id, &ownership::owner(hub, device_id));
                if changed {
                    crate::control::broadcast(app, &id, &owner);
                }
            }
        }
        "ctl" => {
            if let (Some(id), Some(op)) = (str_field("id"), str_field("op")) {
                ownership::apply(hub, app, out, device_id, &id, &op);
            }
        }
        "invoke" => {
            let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
            let cmd = str_field("cmd").unwrap_or_default();
            let args = v.get("args").cloned().unwrap_or_else(|| json!({}));
            if cmd == crate::gitwatch::START_CMD || cmd == crate::gitwatch::STOP_CMD {
                answer_soon(QUICK_FOR);
                let app = app.clone();
                answer_on_worker(out, req_id, move || {
                    crate::gitwatch::serve_peer(&app, conn_id, &cmd, &args)
                });
            } else if crate::peerlogwatch::is_cmd(&cmd) {
                let value = crate::peerlogwatch::serve(conn_id, out, &cmd, &args);
                let _ = out.try_send(result_frame(&req_id, true, value));
            } else {
                dispatch_invoke(hub, app, out, device_id, req_id, &cmd, args);
            }
        }
        // Config sync — dedicated frames that never touch the generic invoke
        // proxy (nor its denylist). The client only sends these after seeing the
        // configSync feature in `ready`, so an older host simply ignores them.
        "syncDigest" | "syncFetch" | "syncApply" => handle_sync(app, out, t, &v),
        // Bring changes — the asking Mac pulls this Mac's working state as one
        // packfile. Same shape as config sync: dedicated frames, gated on the
        // gitBring feature so an older host simply ignores them.
        "gitBringPrepare" | "gitBringState" | "gitBringStates" | "gitBringChunk"
        | "gitBringDone" => crate::gitbringhost::handle_bring(out, t, &v),
        // A session handed to this machine, or taken back from it (handoffhost.rs).
        // Dedicated frames again, gated on the handoff feature.
        "handoffOpen" | "handoffPut" | "handoffLand" | "handoffStop" | "handoffSession"
        | "handoffAnchor" | "handoffClose" | "handoffMemory" => {
            crate::handoffhost::handle(app, out, t, &v)
        }
        // Files of a project here — what git ignores, or any file the asking
        // Mac picked — listed, sent and taken in pieces (ignoredhost.rs). Same
        // shape again, gated on the ignoredSync feature.
        "ignoredList" | "ignoredManifest" | "ignoredRead" | "ignoredWrite" | "ignoredFinish"
        | "ignoredUndo" | "ignoredOrigin" => crate::ignoredhost::handle(out, t, &v),
        // A web server here opened from the client's own localhost (porttunnel.rs).
        // Dedicated frames, gated on the portTunnel feature like the others.
        "tcpOpen" | "tcpData" | "tcpClose" => crate::porttunnel::handle_host(conn_id, out, t, &v),
        // A file attached to a terminal that lives here, streamed in pieces so its
        // size is bounded by this Mac's disk rather than by one frame. Same shape
        // again: gated on the fileUpload feature, so a client that hasn't seen it
        // sends the one-frame upload command instead. A save from a client's copy
        // of a file here travels the same way and ends in `uploadSave` (fileSave),
        // and a file for a project's folder in `uploadPut` (filePut).
        "uploadBegin" | "uploadChunk" | "uploadDone" | "uploadSave" | "uploadPut"
        | "uploadAbort" => {
            answer_soon(QUICK_FOR);
            crate::peeruploadhost::handle(app, out, t, &v)
        }
        // Arm this host's own phone pairing and hand back the QR payload, so the
        // asking Mac can show the code for a machine that has no screen to show it
        // on. A dedicated frame, not an `invoke`: every `remote_*` command is
        // denied there, and this runs in Rust here rather than in a host webview a
        // headless machine may not have.
        "remotePair" => handle_remote_pair(out, &v, || crate::remote::start_pairing_for_peer(app)),
        // Another paired machine went to sleep and the asking one may be away from
        // home: send the signal on this machine's network (peerclient/wake.rs).
        crate::wakeonlan::FEATURE => {
            crate::wakeonlan::handle(&v);
        }
        // The Mac disconnected this one from its side: its access goes with it,
        // rather than staying listed here and authorized.
        "forget" => {
            let _ = revoke_device(app, hub, device_id, false);
            return Err(());
        }
        // A paired Mac updating lpm here. The updater is on the invoke denylist,
        // and this way the install runs in Rust and reports each step straight
        // back to the Mac that asked.
        "selfUpdate" => crate::peerupdate::handle_start(app, out, &v),
        "selfUpdateCancel" => crate::peerupdate::handle_cancel(app, out, &v),
        "selfUpdateImpact" | "selfUpdateSchedule" | "selfUpdateUnschedule" => {
            crate::peerupdate::handle_review(app, out, t, &v)
        }
        // A paired Mac reading or changing this machine's settings. Settings are
        // on the invoke denylist; these frames reach only the fields its Settings
        // view shows for this machine (peersettings.rs).
        "settingsGet" | "settingsSet" => crate::peersettings::handle(app, out, t, &v),
        // The paired Mac's config-sync switch was flipped: the two share one.
        "autoSync" => crate::peerclient::syncswitch::take_from_device(app, device_id, &v),
        // An agent on the paired Mac copying files from or to this machine, held
        // to what this machine allows that Mac (peer/agentfiles.rs).
        "agentPolicySet" | "agentResolve" | "agentManifest" | "agentRead" | "agentWrite"
        | "agentFinish" | "agentDone" => agentfiles::handle(app, hub, out, device_id, t, &v),
        // ...or running a command here, once this machine lets it (peer/agentexec.rs).
        "agentExec" | "agentExecKill" => {
            agentexec::handle(app, hub, out, device_id, conn_id, t, &v)
        }
        // ...on the code it has there, which comes first (peer/agentwork.rs).
        "agentWorkOpen" | "agentWorkPut" | "agentWorkDone" => {
            agentwork::handle(hub, out, device_id, conn_id, t, &v)
        }
        // ...and a turn here, asked for before any code is sent (peer/agentturn.rs).
        "agentTurnWait" | "agentTurnDone" => {
            agentturn::handle(hub, out, device_id, conn_id, t, &v)
        }
        // A client's Claude usage limits, and from its first one on, this
        // machine's own in return (agent_limits_share.rs).
        "limits" => crate::agent_limits_share::from_client(app, conn_id, out, &v),
        // A phone the client Mac is carrying here: it opens this machine's
        // projects without pairing with it (remote/relayed.rs).
        "phoneOpen" | "phoneIn" | "phoneClose" => {
            answer_soon(QUICK_FOR);
            crate::remote::relayed::handle(app, out, conn_id, t, &v)
        }
        // Not a request/reply: the follower states which folders it follows, and
        // this Mac pushes their changes until it says otherwise or goes away.
        "gitFollowWatch" => {
            let cwds = v
                .get("cwds")
                .and_then(Value::as_array)
                .map(|a| {
                    a.iter()
                        .filter_map(Value::as_str)
                        .map(str::to_string)
                        .collect()
                })
                .unwrap_or_default();
            crate::gitwatchhost::set_watched(conn_id, out, cwds);
        }
        _ => {}
    }
    Ok(())
}

/// Answer one `remotePair` request: run the host's pairing and reply over the
/// out-queue with the QR payload. `pair` is the work itself so a test can drive
/// the frame plumbing without an app handle.
fn handle_remote_pair(
    out: &SyncSender<String>,
    v: &Value,
    pair: impl FnOnce() -> Result<Value, String>,
) {
    let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
    let _ = out.try_send(answer_frame(&req_id, pair()));
}

/// Answer one config-sync request from a client. Digest/fetch are read-only;
/// apply backs up the synced config first, then applies with the shared portable-merge
/// rules and refreshes the host UI. A `v:2` request speaks configSync2 and carries
/// the client's sidecar device id; a legacy (`v:1`) request gets the pre-Phase-2
/// map (no revisions, no tombstones) and applies without touching the sidecar.
fn handle_sync(app: &AppHandle, out: &SyncSender<String>, t: &str, v: &Value) {
    let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
    let v2 = v.get("v").and_then(Value::as_u64).unwrap_or(1) >= 2;
    match t {
        // Reading every project's skills takes a while, and this thread also carries
        // the connection's terminals.
        "syncDigest" => {
            let out = out.clone();
            std::thread::spawn(move || {
                let dm = crate::peersync::local_digest_map();
                let dm = if v2 {
                    dm
                } else {
                    crate::peersync::legacy_view(dm)
                };
                let value = serde_json::to_value(dm).unwrap_or(Value::Null);
                let _ = out.try_send(result_frame(&req_id, true, value));
            });
        }
        "syncFetch" => {
            let requested = v
                .get("items")
                .and_then(Value::as_array)
                .map(Vec::as_slice)
                .unwrap_or_default();
            let reply = crate::syncbatch::fetch_reply(requested);
            let _ = out.try_send(result_frame(&req_id, true, reply));
        }
        "syncApply" => {
            let sender = v
                .get("device")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string();
            let record = v2 && !sender.is_empty();
            let items: Vec<crate::peersync::WireItem> =
                serde_json::from_value(v.get("items").cloned().unwrap_or_else(|| json!([])))
                    .unwrap_or_default();
            let mut applied = 0u64;
            let mut errors: Vec<String> = Vec::new();
            match crate::peersync::backup_before(
                items.iter().map(|i| (i.kind.as_str(), i.name.as_str())),
            ) {
                Ok(_) => {
                    // Sidecar entries to write after the files land (revisions of the
                    // received units, keyed under the sending Mac's device id).
                    let snap = crate::syncstate::snapshot();
                    let self_id = snap.device.clone();
                    let mut item_updates: Vec<(String, crate::syncstate::ItemState)> = Vec::new();
                    let mut base_updates: Vec<(String, crate::syncstate::BaseState)> = Vec::new();
                    for it in &items {
                        let key = crate::peersync::item_key(&it.kind, &it.name);
                        match crate::peersync::apply_item(it) {
                            Ok(ap) => {
                                applied += 1;
                                if record {
                                    let local_rev =
                                        snap.items.get(&key).map(|i| i.rev).unwrap_or(0);
                                    let (istate, base) = crate::syncstate::received_state(
                                        &ap.incoming,
                                        it.rev,
                                        &it.device,
                                        ap.deleted,
                                        &ap.stored,
                                        local_rev,
                                        &self_id,
                                    );
                                    item_updates.push((key.clone(), istate));
                                    base_updates.push((key, base));
                                }
                            }
                            Err(e) => errors.push(format!("{}/{}: {e}", it.kind, it.name)),
                        }
                    }
                    if record && !(item_updates.is_empty() && base_updates.is_empty()) {
                        crate::syncstate::mutate(|s| {
                            for (k, istate) in &item_updates {
                                s.set_item(k, istate.clone());
                            }
                            for (k, base) in &base_updates {
                                s.set_base(&sender, k, base.clone());
                            }
                            (true, ())
                        });
                    }
                    let _ = app.emit("projects-changed", ());
                    let _ = app.emit("templates-changed", ());
                    let landed = items.iter().map(|i| (i.kind.as_str(), i.name.as_str()));
                    crate::skillsync_kept::announce(app, landed);
                }
                Err(e) => errors.push(format!("backup failed: {e}")),
            }
            let _ = out.try_send(result_frame(
                &req_id,
                true,
                json!({ "applied": applied, "errors": errors }),
            ));
        }
        _ => {}
    }
}

pub(crate) fn result_frame(req_id: &Value, ok: bool, value: Value) -> String {
    json!({ "t": "result", "reqId": req_id, "ok": ok, "value": value }).to_string()
}

fn answer_frame(req_id: &Value, answer: Result<Value, String>) -> String {
    match answer {
        Ok(value) => result_frame(req_id, true, value),
        Err(e) => result_frame(req_id, false, Value::String(e)),
    }
}

/// Answers `req_id` with what `work` comes to, off the socket thread, which also
/// carries the connection's terminals.
fn answer_on_worker(
    out: &SyncSender<String>,
    req_id: Value,
    work: impl FnOnce() -> Result<Value, String> + Send + 'static,
) {
    let out = out.clone();
    std::thread::spawn(move || {
        let _ = out.try_send(answer_frame(&req_id, work()));
    });
}

/// Route one client `invoke`. Terminal I/O takes the Rust fast path; a denied
/// command replies with an error; everything else is re-emitted into the host's
/// own main-window webview and answered by `peer_dispatch_reply`.
fn dispatch_invoke(
    hub: &PeerHub,
    app: &AppHandle,
    out: &SyncSender<String>,
    device_id: &str,
    req_id: Value,
    cmd: &str,
    args: Value,
) {
    // An upload carries a multi-MB base64 blob. Run it directly in Rust on a
    // worker thread (the temp-write + a possible scp for an ssh-backed host pane
    // can block) and reply async via the out-queue, instead of round-tripping the
    // whole payload through the host webview. Args arrive with the frontend's
    // camelCase keys on this direct path.
    if cmd == "upload_clipboard_image_for_terminal" || cmd == "upload_file_for_terminal" {
        answer_soon(QUICK_FOR);
        let s = |k: &str| {
            args.get(k)
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string()
        };
        let terminal_id = s("terminalId");
        let b64 = s("b64Data");
        let mime = {
            let m = s("mimeType");
            if m.is_empty() {
                "image/png".to_string()
            } else {
                m
            }
        };
        let name = Some(s("name")).filter(|n| !n.trim().is_empty());
        let named_file = cmd == "upload_file_for_terminal";
        let (app, out) = (app.clone(), out.clone());
        std::thread::spawn(move || {
            let state = app.state::<pty::PtyState>();
            let res = if named_file {
                crate::upload::upload_file_for_terminal(state, terminal_id, b64, mime, name)
            } else {
                crate::upload::upload_clipboard_image_for_terminal(state, terminal_id, b64, mime)
            };
            let frame = match res {
                Ok(path) => result_frame(&req_id, true, Value::String(path)),
                Err(e) => result_frame(&req_id, false, Value::String(e)),
            };
            let _ = out.try_send(frame);
        });
        return;
    }
    // A video previewed on the client, or any file it reads in chunks: each
    // range is a disk read, answered from Rust off the socket thread like an
    // upload.
    if cmd == crate::mediapeer::MEDIA_RANGE_CMD || cmd == crate::peerread::FILE_RANGE_CMD {
        answer_soon(QUICK_FOR);
        let media = cmd == crate::mediapeer::MEDIA_RANGE_CMD;
        answer_on_worker(out, req_id, move || {
            if media {
                crate::mediapeer::serve_host(&args)
            } else {
                crate::peerread::serve_host(&args)
            }
        });
        return;
    }
    // A paired computer's Ports view listing this machine's ports, or ending a
    // process holding one. Off the socket thread (lsof and ps take a moment),
    // and answered here so a headless host can.
    if cmd == crate::portsall::LIST_CMD || cmd == crate::portsall::KILL_CMD {
        let kill = cmd == crate::portsall::KILL_CMD;
        answer_on_worker(out, req_id, move || {
            crate::portsall::serve_host(kill, &args)
        });
        return;
    }
    // A paired Mac showing which mail accounts here stopped listening, or closing
    // one of those notices.
    if matches!(
        cmd,
        crate::mail_stopped::peers::LIST_CMD | crate::mail_stopped::peers::CLOSE_CMD
    ) {
        let (app, cmd) = (app.clone(), cmd.to_string());
        answer_on_worker(out, req_id, move || {
            crate::mail_stopped::serve(&app, &cmd, &args)
        });
        return;
    }
    // lpm skills: files, so a headless host has them too, and read off the
    // socket thread since an SSH project's list is a round trip to its host.
    if let Some(kind) = crate::lpm_commands_cmds::peer_kind(cmd) {
        let app = app.clone();
        answer_on_worker(out, req_id, move || {
            crate::lpm_commands_cmds::answer(&app, kind, &args)
        });
        return;
    }
    // MCP servers: the agents' own files, so a headless host has them too.
    if let Some(verb) = crate::remote_mcp_servers::peer_verb(cmd) {
        let app = app.clone();
        answer_on_worker(out, req_id, move || {
            crate::remote_mcp_servers::peer_answer(&app, verb, &args)
        });
        return;
    }
    // A Mac's Stats page or weekly recap counting this machine in. The scan of its history files
    // takes seconds, so it runs off the socket thread, and here rather than on a
    // page a headless host has none of.
    if cmd == "agent_usage_stats" || cmd == crate::weekly_recap::RECAP_CMD {
        let days = args.get("days").and_then(Value::as_i64).unwrap_or(30);
        let week = args
            .get("week")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        let period = args
            .get("period")
            .and_then(|v| serde_json::from_value(v.clone()).ok())
            .unwrap_or_default();
        let recap = cmd == crate::weekly_recap::RECAP_CMD;
        answer_on_worker(out, req_id, move || {
            if recap {
                crate::weekly_recap::local_recap(&week, period)
                    .and_then(|recap| serde_json::to_value(recap).map_err(|e| e.to_string()))
            } else {
                crate::agent_usage::agent_usage_stats(days)
                    .and_then(|stats| serde_json::to_value(stats).map_err(|e| e.to_string()))
            }
        });
        return;
    }
    // A paired Mac's sidebar reading the question an agent here waits on, or
    // answering it: read off the screen in Rust, so a headless host answers too.
    if crate::remote::peer_ask::is_cmd(cmd) {
        let (app, cmd) = (app.clone(), cmd.to_string());
        answer_on_worker(out, req_id, move || {
            crate::remote::peer_ask::serve(&app, &cmd, &args)
        });
        return;
    }
    // A paired Mac asking to be told when a command here ends.
    if crate::tell_when::desktop::is_cmd(cmd) {
        let (app, cmd, device) = (app.clone(), cmd.to_string(), device_id.to_string());
        answer_on_worker(out, req_id, move || {
            crate::tell_when::desktop::serve(&app, &device, &cmd, &args)
        });
        return;
    }
    if let Some(r) = fast_path(app, device_id, cmd, &args) {
        let _ = out.try_send(answer_frame(&req_id, r));
        return;
    }
    if is_denied(cmd) {
        let _ = out.try_send(result_frame(
            &req_id,
            false,
            Value::String(format!("command not permitted over peer connection: {cmd}")),
        ));
        return;
    }
    if names_a_paired_machine(&args) {
        let _ = out.try_send(result_frame(
            &req_id,
            false,
            Value::String(format!("command not permitted over peer connection: {cmd}")),
        ));
        return;
    }
    if app.get_window("main").is_none() {
        let _ = out.try_send(result_frame(
            &req_id,
            false,
            Value::String(format!(
                "host UI unavailable — open the lpm app on the host {MACHINE}"
            )),
        ));
        return;
    }
    let did = hub.inner.next_dispatch.fetch_add(1, Ordering::SeqCst) + 1;
    // A single background reaper (spawn_dispatch_reaper) sweeps entries past their
    // deadline, so a dispatch the host webview never answers still fails the
    // client's peer_invoke fast — without parking a thread per request.
    hub.inner.pending.lock().unwrap().insert(
        did,
        PendingDispatch {
            out: out.clone(),
            client_req: req_id.clone(),
            deadline: Instant::now() + dispatch_timeout(cmd),
        },
    );
    let _ = app.emit(
        "peer-invoke",
        json!({ "reqId": did, "cmd": cmd, "args": args }),
    );
}

/// Commands that run a coding agent (aigen.rs), which takes minutes, not seconds.
const AGENT_COMMANDS: &[&str] = &[
    "generate_action_yaml",
    "generate_agent_skill",
    "generate_branch_name",
    "generate_claude_statusline",
    "generate_commit_message",
    "generate_commit_split",
    "generate_pr_description",
    "generate_pr_title",
    "generate_project_config",
    "resolve_merge_conflicts_with_ai",
    "transform_text",
];

/// Commands that go through every file of a project or a cache.
const DISK_COMMANDS: &[&str] = &[
    "copy_space",
    "copy_used",
    "disk_add_folder",
    "disk_clean",
    "disk_clean_unused",
    "disk_in_use_size",
    "disk_largest",
    "disk_look",
    "disk_other_parts",
    "disk_other_size",
    "disk_reset",
    "disk_simulator_apps",
    "free_copy_space",
];

/// How long this host's page may take to answer `cmd` for a client: most answer
/// at once; a coding agent, an install, a copy's cleanup script or a Tailscale
/// sign-in take longer.
pub(crate) fn dispatch_timeout(cmd: &str) -> Duration {
    if AGENT_COMMANDS.contains(&cmd) {
        AGENT_DISPATCH_TIMEOUT
    } else if matches!(
        cmd,
        "install_kokoro" | "uninstall_kokoro" | "install_phonon" | "uninstall_phonon"
    ) {
        INSTALL_DISPATCH_TIMEOUT
    } else if cmd == "video_setup_install" {
        crate::video_setup::LONGEST_INSTALL
    } else if DISK_COMMANDS.contains(&cmd)
        || matches!(
            cmd,
            "remove_project" | "remove_project_cascade" | "remove_projects" | "trash_project"
        )
    {
        REMOVE_DISPATCH_TIMEOUT
    } else if cmd == "speech_sample" {
        SAMPLE_DISPATCH_TIMEOUT
    } else if cmd == "tailnet_sign_in" {
        TAILNET_DISPATCH_TIMEOUT
    } else {
        DISPATCH_TIMEOUT
    }
}

/// This host's own phone and Tailscale settings, which a paired Mac changes from
/// its Settings for this machine, as this machine's Settings would, and one of
/// this host's tabs opened on its phones from that tab's menu. Pairing a
/// phone has its own frame (`remotePair`). Switching the tailnet off or signing
/// out stays this machine's alone: a host reached only over it would be cut off
/// for good.
const HOST_MOBILE_COMMANDS: &[&str] = &[
    "remote_state",
    "remote_set_config",
    "remote_set_keep_awake",
    "remote_rename_device",
    "remote_revoke_device",
    "remote_tab_phones",
    "remote_open_on_phone",
    "tailnet_state",
    "tailnet_sign_in",
];

/// One long-lived thread that fails any webview dispatch whose reply never came
/// within DISPATCH_TIMEOUT. Runs for the process lifetime (started once from
/// `start`), scanning on a 1s tick — a reply arriving first removes the entry in
/// `peer_dispatch_reply`, so a live dispatch is never touched here.
fn spawn_dispatch_reaper(hub: PeerHub, app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(1));
        let now = Instant::now();
        let moved = hub.inner.presence.sweep(now);
        if !moved.is_empty() {
            lastseen::save(&hub, &moved);
            let _ = app.emit(presence::CHANGED_EVENT, ());
        }
        let expired: Vec<PendingDispatch> = {
            let mut pending = hub.inner.pending.lock().unwrap();
            let ids: Vec<u64> = pending
                .iter()
                .filter(|(_, p)| p.deadline <= now)
                .map(|(k, _)| *k)
                .collect();
            ids.into_iter()
                .filter_map(|id| pending.remove(&id))
                .collect()
        };
        for p in expired {
            let _ = p.out.try_send(result_frame(
                &p.client_req,
                false,
                Value::String("host did not respond".to_string()),
            ));
        }
    });
}

/// Terminal I/O commands executed directly in Rust (no webview round-trip),
/// mirroring the mobile server's use of the pty::remote_* accessors. Returns None
/// for any other command so dispatch falls through to the webview path.
fn fast_path(
    app: &AppHandle,
    device_id: &str,
    cmd: &str,
    args: &Value,
) -> Option<Result<Value, String>> {
    let state = app.state::<pty::PtyState>();
    let s = |k: &str| {
        args.get(k)
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string()
    };
    let u16f = |k: &str| args.get(k).and_then(Value::as_u64).unwrap_or(0) as u16;
    match cmd {
        "write_terminal" => {
            // The echo comes back from the terminal's reader thread.
            answer_soon(ECHO_WITHIN);
            let written = match args.get("again").and_then(Value::as_bool) {
                Some(again) => {
                    crate::remote::press_message_enter(app, &s("id"), &s("data"), again)
                }
                None => {
                    if args.get("copy") != Some(&Value::Bool(true)) {
                        crate::tell_when::desktop::typed_from(device_id, &s("id"), &s("data"));
                    }
                    pty::remote_input(app, args)
                }
            };
            Some(written.map(|()| Value::Null))
        }
        "resize_terminal" => {
            let id = s("id");
            // Something else holds it, and renders at the size it set.
            if !ownership::may_resize(app, device_id, &id) {
                ptysize::refused(app, device_id, &id);
                return Some(Ok(Value::Null));
            }
            cancel_nudge(app, &id);
            Some(pty::remote_resize(app, &id, u16f("cols"), u16f("rows")).map(|_| Value::Null))
        }
        "ack_terminal_data" => {
            // Args arrive with the frontend's camelCase keys — they bypass Tauri's
            // snake_case conversion on this direct path (unlike the webview tier).
            let char_count = args.get("charCount").and_then(Value::as_i64).unwrap_or(0);
            Some(pty::ack_terminal_data(state, s("id"), char_count).map(|_| Value::Null))
        }
        // Answered here, not by the host's page: a Mac restoring its tabs asks
        // this first, often while a just-restarted host is still loading it.
        "terminal_exists" => Some(Ok(Value::Bool(pty::session_exists(&state, &s("id"))))),
        "terminal_folder" => Some(Ok(json!(crate::termfolder::folder_of(&state, &s("id"))))),
        // Also answered here: a headless host has no page to ask.
        "list_project_terminals" => {
            let hub = app.state::<crate::remote::RemoteHub>();
            let with_tabs = args
                .get("withTabs")
                .and_then(Value::as_bool)
                .unwrap_or(false);
            let project = s("projectName");
            // Tabs restored for this ask announce themselves (terminals-changed).
            crate::remote::tabs::wake(app, &hub, &project);
            Some(Ok(crate::remote::project_listing(
                app, &hub, &project, with_tabs,
            )))
        }
        // The folders the host's own sidebar groups its projects into. Here, not
        // on the page: they are files, and a headless host has folders too.
        crate::hostfolders::READ_CMD => Some(Ok(crate::hostfolders::layout())),
        crate::hostfolders::EDIT_CMD => Some(crate::hostfolders::edit(app, args)),
        // The global config is denied as a whole; these reach only its jobs.
        crate::hostjobs::SAVE_CMD => Some(crate::hostjobs::save(app, args)),
        // This machine's Claude accounts in one answer (hostclaude.rs).
        crate::hostclaude::READ_CMD => Some(Ok(crate::hostclaude::read())),
        crate::hostjobs::DELETE_CMD => Some(crate::hostjobs::delete(app, args)),
        // Whether this machine has, runs or ran a job another one is about to.
        crate::jobs::machines::RUNS_CMD => Some(crate::jobs::machines::answer(args)),
        crate::jobs::skip_next::HOST_CMD => Some(crate::jobs::skip_next::answer(app, args)),
        "stop_terminal" => {
            let id = s("id");
            Some(pty::stop_terminal(app.clone(), state, id.clone()).map(|_| {
                // Only wire calls reach this path, so the event means "the peer
                // closed this terminal" — the host UI removes its adopted tab
                // instead of leaving a dead one. Host-local closes never emit it.
                let _ = app.emit("peer-terminal-closed", id);
                Value::Null
            }))
        }
        cmd if cmd.starts_with("peer_share") => crate::tabshare::answer_machine(app, cmd, args),
        cmd if cmd.starts_with("keep_awake_") => crate::keepawake_cmds::answer_peer(cmd, args),
        // A Mac answering a sign-in this machine's agent asked for, so a server
        // with no window to dispatch to answers it too.
        cmd if cmd.starts_with("signin_") => crate::signin::serve_peer(app, device_id, cmd, args),
        // This machine's message history, which a headless host keeps too.
        cmd if cmd.starts_with("message_history_") => {
            crate::message_history_machines::serve_peer(app, cmd, args)
        }
        _ => None,
    }
}

/// The Mac sending a command strips its own markers, so a path still marked
/// names a machine paired with this host, not with the sender: answering would
/// have this host fetch from it on the sender's behalf.
fn names_a_paired_machine(args: &Value) -> bool {
    match args {
        Value::String(s) => crate::mediapeer::split_peer_path(s).is_some(),
        Value::Array(a) => a.iter().any(names_a_paired_machine),
        Value::Object(o) => o.values().any(names_a_paired_machine),
        _ => false,
    }
}

/// Host-side denylist: commands the host refuses to run for a peer. The client
/// router carries the same guard, so this is defense in depth — when in doubt
/// project-scoped ops are allowed and app-meta ops are denied.
fn is_denied(cmd: &str) -> bool {
    if HOST_MOBILE_COMMANDS.contains(&cmd) {
        return false;
    }
    if cmd.starts_with("peer_") || cmd.starts_with("remote_") || cmd.starts_with("tailnet_") {
        return true;
    }
    matches!(
        cmd,
        // terminal control ownership — a peer only ever claims via `sub` (owner
        // kind "peer"); these would let a client forge/steal ownership under any
        // kind and strand the host's windows.
        "terminal_claim_control"
            | "terminal_present_control"
            | "terminal_unpresent_control"
            // the terminals the host kept are this machine's windows' to take
            // back: one taken by a paired Mac never gets a tab here.
            | "adopt_terminal"
            | "show_terminal"
            | "unclaimed_terminals"
            // this machine's window answering lpm itself
            | "answer_tab_request"
            // global host mutators (sidebar / project order / composer + generator
            // + work-status config / saved terminals / stop-everything) — not
            // project-scoped.
            | "save_groups"
            | "reorder_projects"
            | "save_composer_actions"
            | "save_generators"
            | "save_generator_icon"
            | "save_work_statuses"
            | "save_terminals"
            | "stop_all"
            // window / dock / detached-window focus
            | "focus_main_window"
            | "set_attention_badge"
            | "focus_detached_window"
            | "restore_detached_windows"
            | "list_detached_projects"
            | "detach_project"
            | "attach_project"
            | "save_window_size"
            // How big this machine draws lpm is chosen at its own screen.
            | "set_interface_size"
            // app settings and config import/export. The global and repo configs
            // are a paired Mac's to edit, as they are this one's.
            | "save_settings"
            | "preview_import"
            | "import_config"
            | "export_config"
            // updater / installers
            | "check_for_update"
            | "release_notes"
            | "install_update"
            | "cancel_update"
            // The CLI asks for an administrator's password on this machine's
            // screen, which nobody at the asking Mac can answer.
            | "install_cli"
            // The voice engines' installs are not here: a paired Mac's Settings
            // installs them for this machine as its own Settings would.
            // install_agent_skill is deliberately NOT here either. It writes the
            // host's OWN embedded copies, so it can't
            // skew them against the binary that is running; it restarts nothing,
            // so it costs none of the agents a reinstall would; and a headless
            // host's skills are precisely the thing its Mac has no other way to
            // repair. The Mac's own Settings button can't arrive here by
            // accident either — it carries no arguments, so nothing marks it for
            // a host and it stays local (see router.ts).
            | "uninstall_app"
            // Claude accounts are not here: a paired Mac manages this machine's
            // as its own Settings would. They hold labels, not credentials, and a
            // sign-in runs in a terminal here the Mac attaches to.
            // host-local audio / voice
            | "start_tts"
            | "stop_tts"
            | "pause_tts"
            | "resume_tts"
            | "play_sound_preview"
            | "voice_to_text_toggle"
            | "voice_to_text_start"
            | "voice_to_text_stop"
            | "voice_to_text_cancel"
            | "voice_to_text_open"
            // launch an app on this machine's screen; the Mac asking opens its own
            | "open_in"
            | "open_file_in_editor"
            | "open_path_in_default_app"
            | "reveal_in_finder"
            // a folder picker on this machine's screen; the Mac asking saves
            // the attachment's bytes on its own
            | "notes_save_attachment"
            | "notes_save_attachment_data"
            // a save dialog on this machine's screen; the Mac asking downloads
            // the file itself
            | "download_project_file"
            | "cancel_file_download"
            // host-local browser overlay
            | "open_browser"
            | "close_browser"
            | "hide_browser"
            | "cut_pages"
            | "page_still"
            | "keep_browsers"
            | "navigate_browser"
            | "set_browser_bounds"
            | "set_browser_theme"
            | "browser_back"
            | "browser_forward"
            | "browser_reload"
            | "clear_site_data"
            | "stop_browser"
            | "pick_in_browser"
            | "name_browser_pick"
            | "step_browser_pick"
            | "send_browser_pick"
            | "find_in_browser"
            | "set_browser_zoom"
            | "cancel_browser_pick"
            // vault key material
            | "vault_export_key"
            | "vault_import_key"
            | "vault_pick_backup"
            | "vault_backed_up_at"
            // this machine's own paired computers, with their projects and
            // homes: the asking Mac's composer lists its own
            | "agent_mention_computers"
    )
}

// --- event forwarding ---------------------------------------------------------

fn install_forwarders(hub: &PeerHub, app: &AppHandle) {
    for name in FORWARDED_EVENTS {
        let h = hub.clone();
        let name = name.to_string();
        app.listen(name.clone(), move |e| {
            // Only forward while the server is live; skip the JSON parse otherwise.
            if !h.inner.enabled.load(Ordering::Relaxed) {
                return;
            }
            let payload: Value = serde_json::from_str(e.payload()).unwrap_or(Value::Null);
            broadcast(&h, json!({ "t": "evt", "name": name, "payload": payload }));
        });
    }
}

// --- frontend commands --------------------------------------------------------

/// Pairing state for the Another computer screen: the outstanding code plus the
/// addresses a client can reach this Mac at, or null when no code is pending.
fn pairing_value(cfg: &HostConfig) -> Value {
    if cfg.pairing_code.is_empty() || invite::expired(cfg) {
        return Value::Null;
    }
    json!({
        "code": cfg.pairing_code,
        "port": effective_port(cfg.port),
        "hosts": invite_hosts(cfg),
        "fp": crate::remotetls::fingerprint(),
        "expiresAt": invite::expires_at(cfg),
    })
}

fn host_state_value(hub: &PeerHub) -> Value {
    let cfg = hub.host_config();
    let connected = hub.inner.presence.connected();
    let devices: Vec<Value> = cfg
        .devices
        .iter()
        .map(|d| {
            json!({ "id": d.id, "name": d.name, "platform": d.platform, "hostId": d.host_id,
                "connected": connected.contains(&d.id),
                "createdAt": d.created_at, "lastSeen": d.last_seen,
                "agentFiles": d.agent_files.access, "agentScope": d.agent_files.scope,
                "agentRun": d.agent_files.run })
        })
        .collect();
    let pair_requests: Vec<Value> = hub
        .inner
        .pair_requests
        .lock()
        .unwrap()
        .iter()
        .map(|p| json!({ "id": p.id, "name": p.name, "sas": p.sas }))
        .collect();
    let asking = !pair_requests.is_empty();
    let plan = listen::plan(&cfg, hub.inner.sharing.load(Ordering::SeqCst));
    json!({
        "enabled": cfg.enabled,
        "port": effective_port(cfg.port),
        "lan": cfg.lan,
        "bindAddress": plan.as_ref().map_or_else(|| bind_address(&cfg), |p| p.bind.clone()),
        "guestsOnly": plan.is_some_and(|p| !p.paired),
        "running": hub.inner.running.load(Ordering::Relaxed),
        "hostId": cfg.host_id,
        "lanHost": crate::netif::lan_ip(),
        "pairing": pairing_value(&cfg),
        "cancelTurnsControlOff": invite::cancel_turns_off(&cfg, asking),
        "devices": devices,
        "pairRequests": pair_requests,
    })
}

/// Combined host+client state for the Another computer and Server screens.
/// Client peer rows carry their live connection status from peerclient.rs.
pub(crate) fn state_value(hub: &PeerHub, client: &crate::peerclient::PeerClientHub) -> Value {
    json!({ "host": host_state_value(hub), "peers": client.peers_state() })
}

#[tauri::command]
pub fn peer_state(
    hub: State<'_, PeerHub>,
    client: State<'_, crate::peerclient::PeerClientHub>,
) -> Value {
    state_value(&hub, &client)
}

/// Apply the pane's settings; the port the listener moves to, if it moves.
fn set_host(host: &mut HostConfig, enabled: bool, port: u16, lan: bool) -> Option<u16> {
    let moving_to = hostport::moving_to(host, enabled, port);
    host.enabled = enabled;
    host.port = port;
    host.lan = lan;
    // An invite made before control went off must not come back to life when
    // it's turned on again, long after whoever it was for gave up.
    if !enabled {
        invite::clear_code(host);
        host.before_invite = None;
    }
    moving_to
}

#[tauri::command]
pub async fn peer_host_set_config(
    app: AppHandle,
    hub: State<'_, PeerHub>,
    enabled: bool,
    port: u16,
    lan: bool,
) -> Result<Value, String> {
    let moving_to = {
        let mut cfg = hub.inner.config.lock().unwrap();
        let mut host = cfg.host.clone();
        let moving_to = set_host(&mut host, enabled, port, lan);
        if let Some(port) = moving_to {
            hostport::check_free(&bind_address(&host), port)?;
        }
        cfg.host = host;
        let snapshot = cfg.clone();
        drop(cfg);
        save_config(&snapshot)?;
        moving_to
    };
    if moving_to.is_some_and(|port| hostport::announce(&hub, port)) {
        let _ = tauri::async_runtime::spawn_blocking(|| std::thread::sleep(LAST_FRAME_GRACE)).await;
    }
    apply(&hub, &app);
    let _ = app.emit("peer-state-changed", ());
    Ok(host_state_value(&hub))
}

/// Start (or refresh) a single-use pairing code and return it with the candidate
/// addresses. Shared by the Another computer screen and the `lpm pair` socket
/// verb — a headless host has no UI to click, and a second bring-up path would be
/// a second way to get the crypto wrong.
///
/// `bind` widens (or narrows) the listener so the pairing machine can reach us.
/// The pane always passes every interface: two Macs find each other over the LAN.
/// A headless host must ASK — it may sit on a public IP with no firewall, where
/// every interface means the open internet, and it is typically reached through a
/// tunnel to loopback anyway. `None` leaves the current binding untouched.
/// The config half of `start_pairing`, split out so the binding decision — the part
/// that can expose a port to the internet — is testable without an AppHandle.
fn arm_pairing_code(cfg: &mut PeerConfig, code: &str, bind: Option<&str>) -> u16 {
    invite::remember(&mut cfg.host);
    cfg.host.pairing_code = code.to_string();
    cfg.host.pairing_code_armed_at = crate::status::now_millis();
    cfg.host.enabled = true;
    if let Some(addr) = bind {
        cfg.host.bind_address = addr.to_string();
        // Keep the old bool honest rather than letting the two disagree: it still
        // drives the pane's toggle, and an older build reading this file has
        // nothing else to go on.
        cfg.host.lan = addr != LOOPBACK;
    }
    effective_port(cfg.host.port)
}

pub(crate) fn start_pairing(
    app: &AppHandle,
    hub: &PeerHub,
    bind: Option<&str>,
) -> Result<Value, String> {
    let listening = bind.map_or_else(|| bind_address(&hub.host_config()), String::from);
    listen::check_address(&listening)?;
    let code = gen_pairing_code();
    let (port, host) = invite::save_change(hub, |cfg| arm_pairing_code(cfg, &code, bind))?;
    let hosts = invite_hosts(&host);
    apply(hub, app);
    invite::expire_in_time(app, hub);
    let _ = app.emit("peer-state-changed", ());
    // The invite carries this Mac's leaf fingerprint so the joining Mac can pin it
    // up front (like the phone's pairing QR). Reading it here also forces the shared
    // identity to exist before the listener starts presenting it.
    Ok(json!({ "code": code, "port": port, "hosts": hosts, "fp": crate::remotetls::fingerprint() }))
}

/// The invite waiting here, or a new one, for a machine that pairs back with this
/// one. It arrives over the network; an address someone chose to listen on stays.
pub(crate) fn waiting_or_new_invite(app: &AppHandle, hub: &PeerHub) -> Result<Value, String> {
    let host = hub.host_config();
    let waiting = pairing_value(&host);
    if host.enabled && !waiting.is_null() {
        return Ok(waiting);
    }
    let chosen = !host.bind_address.trim().is_empty();
    start_pairing(app, hub, (!chosen).then_some(ALL_INTERFACES))
}

#[tauri::command]
pub async fn peer_host_start_pairing(
    app: AppHandle,
    hub: State<'_, PeerHub>,
) -> Result<Value, String> {
    start_pairing(&app, &hub, Some(ALL_INTERFACES))
}

/// Pack a `start_pairing` result into the one copy-pasteable token the joining
/// Mac accepts. Must stay byte-identical to `encodeInvite` in src/peer/invite.ts:
/// `lpm-pair:` + unpadded base64url of `{v:2, h:hosts, p:port, c:code, f?:fp}`.
pub(crate) fn encode_invite(pairing: &Value) -> String {
    let mut payload = json!({
        "v": 2,
        "h": pairing.get("hosts").cloned().unwrap_or(json!([])),
        "p": pairing.get("port").and_then(Value::as_u64).unwrap_or(0),
        "c": pairing.get("code").and_then(Value::as_str).unwrap_or(""),
    });
    if let Some(fp) = pairing.get("fp").and_then(Value::as_str) {
        if !fp.is_empty() {
            payload["f"] = json!(fp);
        }
    }
    use base64::Engine;
    let encoded = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(payload.to_string());
    format!("lpm-pair:{encoded}")
}

/// Withdraw the waiting invite, and turn control off again when the invite is all
/// it was on for. `inviteWithdrawn` is false when there was none left to cancel.
pub(crate) fn cancel_pairing(app: &AppHandle, hub: &PeerHub) -> Result<Value, String> {
    let asking = !hub.inner.pair_requests.lock().unwrap().is_empty();
    let (done, _) = invite::save_change(hub, |cfg| invite::withdraw(&mut cfg.host, asking))?;
    if done.turned_off {
        apply(hub, app);
    }
    let _ = app.emit("peer-state-changed", ());
    let mut state = host_state_value(hub);
    state["inviteWithdrawn"] = json!(done.invite);
    Ok(state)
}

#[tauri::command]
pub async fn peer_host_cancel_pairing(
    app: AppHandle,
    hub: State<'_, PeerHub>,
) -> Result<Value, String> {
    cancel_pairing(&app, &hub)
}

#[tauri::command]
pub async fn peer_host_revoke_device(
    app: AppHandle,
    hub: State<'_, PeerHub>,
    id: String,
) -> Result<Value, String> {
    revoke_device(&app, &hub, &id, true)?;
    Ok(host_state_value(&hub))
}

/// `block` when the removal is this machine's decision rather than the other
/// one's own: that machine is then told, live or when it next connects, and
/// drops this one from its list too.
fn revoke_device(app: &AppHandle, hub: &PeerHub, id: &str, block: bool) -> Result<(), String> {
    remove_device(hub, id, block)?;
    let _ = app.emit("peer-state-changed", ());
    Ok(())
}

fn remove_device(hub: &PeerHub, id: &str, block: bool) -> Result<(), String> {
    {
        let mut cfg = hub.inner.config.lock().unwrap();
        cfg.host.devices.retain(|d| d.id != id);
        if block {
            cfg.host.revoke(id);
        }
        let snapshot = cfg.clone();
        drop(cfg);
        save_config(&snapshot)?;
    }
    // Drop any live connection for the revoked device: woken, its loop finds the
    // device gone and tells the machine before it exits.
    wake_conns(hub, Some(id));
    hub.inner
        .clients
        .lock()
        .unwrap()
        .retain(|_, c| c.device_id != id);
    Ok(())
}

/// Resolve a pending tap-to-approve pairing request with the user's decision.
/// `reciprocal` also pairs the reverse direction (this Mac controls the requester).
#[tauri::command]
pub async fn peer_host_respond_pairing(
    app: AppHandle,
    hub: State<'_, PeerHub>,
    id: String,
    accept: bool,
    reciprocal: bool,
) -> Result<Value, String> {
    // Yes counts from here, not from when the waiting connection picks it up.
    if accept {
        let _ = invite::save_change(&hub, |cfg| cfg.host.before_invite = None);
    }
    hub.resolve_pair_request(&id, accept, reciprocal);
    let _ = app.emit("peer-state-changed", ());
    Ok(host_state_value(&hub))
}

/// Called by the host's main-window dispatcher with the outcome of running a
/// re-emitted command, delivering the result back to the waiting client.
#[tauri::command]
pub fn peer_dispatch_reply(hub: State<'_, PeerHub>, req_id: u64, ok: bool, value: Value) {
    if let Some(p) = hub.inner.pending.lock().unwrap().remove(&req_id) {
        let _ = p.out.try_send(result_frame(&p.client_req, ok, value));
    }
}

// --- crypto / net helpers -----------------------------------------------------

fn gen_token() -> String {
    let mut b = [0u8; 32];
    getrandom::fill(&mut b).expect("csprng");
    base64_url(&b)
}

fn base64_url(b: &[u8]) -> String {
    use base64::Engine as _;
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(b)
}

pub(crate) fn gen_pairing_code() -> String {
    let mut b = [0u8; 4];
    let _ = getrandom::fill(&mut b);
    let n = u32::from_be_bytes(b);
    format!("{:04X}-{:04X}", (n >> 16) & 0xFFFF, n & 0xFFFF)
}

/// A 6-digit short-authentication string shown on both Macs for a tap-to-approve
/// pairing. Rejection-sampled to stay uniform over 000000..=999999 (no modulo
/// bias): 32-bit draws land in [0, 4_294_000_000) before the % 1_000_000.
fn gen_sas() -> String {
    const LIMIT: u32 = 4_294_000_000; // largest multiple of 1_000_000 below 2^32
    loop {
        let mut b = [0u8; 4];
        getrandom::fill(&mut b).expect("csprng");
        let n = u32::from_be_bytes(b);
        if n < LIMIT {
            return format!("{:06}", n % 1_000_000);
        }
    }
}

/// An 8-char lowercase-hex slug, unique among already-paired devices.
fn gen_slug(existing: &[PeerDevice]) -> String {
    loop {
        let mut b = [0u8; 4];
        let _ = getrandom::fill(&mut b);
        let s = hex::encode(b);
        if !existing.iter().any(|d| d.slug_assigned == s) {
            return s;
        }
    }
}

pub(crate) fn sha256_hex(bytes: &[u8]) -> String {
    hex::encode(Sha256::digest(bytes))
}

pub(crate) fn ct_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for i in 0..a.len() {
        diff |= a[i] ^ b[i];
    }
    diff == 0
}

/// This host's user-facing name, for the client's peer list.
pub(crate) fn machine_name() -> String {
    crate::sys::machine_name()
}

/// Which OS this end is, reported both ways during pairing and on every auth.
/// `std::env::consts::OS` spelling ("macos" / "linux" / "windows") — not
/// `get_platform`'s Go-style "darwin/arm64", which exists to match update-asset
/// names. Whether anyone is at the machine rides beside it as `hostHeadless`:
/// Linux is a desktop too, so the OS alone no longer says it is a host.
pub(crate) fn platform_id() -> &'static str {
    std::env::consts::OS
}

/// Addresses to advertise for pairing, most-preferred first: LAN IP then
/// Tailscale IP, falling back to loopback.
/// The addresses to put in an invite.
///
/// Bound to one interface, that interface is the only truthful answer — listing
/// the machine's other addresses would hand someone a token that cannot connect,
/// and on a loopback-bound host the LAN address is exactly the misleading one.
/// Bound to everything, any of them may work, so offer them all and let the
/// joining machine try in order.
pub(crate) fn invite_hosts(cfg: &HostConfig) -> Vec<String> {
    hosts_for(bind_address(cfg))
}

/// The addresses a shared tab's invite names (peer/listen.rs).
pub(crate) fn share_hosts(cfg: &HostConfig) -> Vec<String> {
    hosts_for(listen::share_bind(cfg))
}

fn hosts_for(bind: String) -> Vec<String> {
    if bind != ALL_INTERFACES {
        return vec![bind];
    }
    candidate_hosts()
}

pub(crate) fn candidate_hosts() -> Vec<String> {
    let mut hosts = Vec::new();
    if let Some(ip) = crate::netif::lan_ip() {
        hosts.push(ip);
    }
    // Reachable from anywhere on the shared tailnet, not just the LAN — through
    // the Tailscale app, or lpm's built-in node.
    for ip in [crate::netif::tailscale_ip(), crate::tailnet::ip()]
        .into_iter()
        .flatten()
    {
        if !hosts.contains(&ip) {
            hosts.push(ip);
        }
    }
    if hosts.is_empty() {
        hosts.push("127.0.0.1".to_string());
    }
    hosts
}

#[cfg(test)]
mod tests {
    use super::*;

    // A headless host has no speaker, so it forwards the transition instead of
    // chiming. If this name ever drops off the list the host simply goes quiet —
    // no error, no log, just a Mac that stops hearing its agents.
    #[test]
    fn the_status_chime_is_forwarded_to_peers() {
        assert!(FORWARDED_EVENTS.contains(&crate::sound::STATUS_SOUND_EVENT));
    }

    // A Mac's tab only learns which conversation to resume from this event; a
    // host that kept it to itself left every restored agent tab starting fresh.
    #[test]
    fn the_agent_session_is_forwarded_to_peers() {
        assert!(FORWARDED_EVENTS.contains(&"agent-session"));
    }

    // A Mac lets in the guests of the tabs it shared on a headless host, which
    // it only hears of through these.
    #[test]
    fn a_mac_hears_who_asks_to_join_what_it_shared_here() {
        assert!(HOST_FEATURES.contains(&crate::tabshare::TAB_SHARE_FEATURE));
        for event in [
            crate::tabshare::CHANGED_EVENT,
            crate::tabshare::TYPED_EVENT,
            crate::tabshare::KNOCK_EVENT,
        ] {
            assert!(FORWARDED_EVENTS.contains(&event), "{event}");
        }
    }

    // Terminal output can fill a slow client's queue; an agent's status event
    // that doesn't fit must still reach it once the queue drains.
    #[test]
    fn an_event_dropped_on_a_full_queue_is_owed_a_relist() {
        let hub = PeerHub::default();
        let (tx, rx) = mpsc::sync_channel::<String>(1);
        let missed_event = Arc::new(AtomicBool::new(false));
        hub.inner.clients.lock().unwrap().insert(
            1,
            Conn {
                tx,
                subs: Arc::default(),
                device_id: "d".into(),
                missed_event: missed_event.clone(),
                guest: false,
            },
        );
        broadcast(&hub, json!({ "t": "evt", "name": "status-changed" }));
        assert!(!missed_event.load(Ordering::Relaxed));
        broadcast(&hub, json!({ "t": "evt", "name": "status-changed" }));
        assert!(missed_event.load(Ordering::Relaxed));
        assert!(rx.try_recv().is_ok());

        let frame: Value = serde_json::from_str(&missed_events_frame()).unwrap();
        assert_eq!(frame["t"], "evt");
        assert!(FORWARDED_EVENTS.contains(&frame["name"].as_str().unwrap()));
    }

    // A guest was let into one tab; another project's status or output would
    // tell it about everything else on this machine.
    #[test]
    fn events_and_device_frames_never_reach_a_guest() {
        let hub = PeerHub::default();
        let conn = |tx, device_id: &str, guest| Conn {
            tx,
            subs: Arc::default(),
            device_id: device_id.into(),
            missed_event: Arc::default(),
            guest,
        };
        let (paired_tx, paired_rx) = mpsc::sync_channel::<String>(4);
        let (guest_tx, guest_rx) = mpsc::sync_channel::<String>(4);
        {
            let mut clients = hub.inner.clients.lock().unwrap();
            clients.insert(1, conn(paired_tx, "d", false));
            clients.insert(2, conn(guest_tx, "g", true));
        }
        broadcast(&hub, json!({ "t": "evt", "name": "status-changed" }));
        assert!(paired_rx.try_recv().is_ok());
        assert!(guest_rx.try_recv().is_err());
    }

    #[test]
    fn a_gone_terminal_answers_with_an_exit_that_says_so() {
        let v = gone_frame("web-1727000000000");
        assert_eq!(v.get("t").and_then(Value::as_str), Some("exit"));
        assert_eq!(
            v.get("id").and_then(Value::as_str),
            Some("web-1727000000000")
        );
        assert_eq!(v.get("code").and_then(Value::as_i64), Some(-1));
        assert_eq!(v.get("gone").and_then(Value::as_bool), Some(true));
    }

    // Subscribing to a terminal that is gone would register a viewer nothing
    // will ever tell about an exit, and seed it an empty screen.
    #[test]
    fn attaching_to_a_gone_terminal_subscribes_nothing() {
        let hub = PeerHub::default();
        hub.inner.rings.locked().push("web-1", "old screen");
        let subs = Mutex::new(HashSet::new());
        assert!(hub.ring_attach(&subs, "web-1", None, 0, || false).is_none());
        assert!(subs.lock().unwrap().is_empty());

        let (data, off, reset) = hub.ring_attach(&subs, "web-1", None, 0, || true).unwrap();
        assert_eq!((data.as_str(), off, reset), ("old screen", 10, true));
        assert!(subs.lock().unwrap().contains("web-1"));
    }

    // A shared tab's guest picks its own `from`, and one from before the share
    // began must not reach back past it.
    #[test]
    fn a_resume_from_before_the_floor_reseeds_from_it() {
        let hub = PeerHub::default();
        hub.inner
            .rings
            .locked()
            .push("web-1", "export TOKEN=secret\n");
        let floor = hub.ring_offset("web-1");
        hub.inner.rings.locked().push("web-1", "after");
        let subs = Mutex::new(HashSet::new());
        let (data, off, reset) = hub
            .ring_attach(&subs, "web-1", Some(0), floor, || true)
            .unwrap();
        assert_eq!((data.as_str(), off, reset), ("after", floor + 5, true));
    }

    #[test]
    fn config_roundtrips_both_roles() {
        let cfg = PeerConfig {
            host: HostConfig {
                enabled: true,
                lan: true,
                bind_address: "100.64.0.5".into(),
                port: 9100,
                pairing_code: "AB12-CD34".into(),
                pairing_code_armed_at: 0,
                before_invite: Some(invite::BeforeInvite {
                    lan: true,
                    bind_address: "100.64.0.5".into(),
                }),
                host_id: "host-1".into(),
                devices: vec![PeerDevice {
                    id: "d1".into(),
                    name: "Studio".into(),
                    token_sha256: sha256_hex(b"t"),
                    slug_assigned: "abcd1234".into(),
                    created_at: 7,
                    platform: "macos".into(),
                    ..Default::default()
                }],
                revoked: vec!["d0".into()],
            },
            peers: vec![PeerEntry {
                slug: "beefcafe".into(),
                alias: "Laptop".into(),
                host: "100.64.0.5".into(),
                addrs: vec!["192.168.1.5".into()],
                port: 8766,
                device_id: "x".into(),
                token: "secret".into(),
                host_id: "hid".into(),
                tls_fp: Some("deadbeef".into()),
                enabled: true,
                last_sync_at: 0,
                auto_sync: true,
                auto_sync_at: 9,
                platform: "linux".into(),
                headless: Some(false),
                time_zone: Some(crate::hosttimezone::TimeZone {
                    name: "UTC".into(),
                    offset: 0,
                }),
                version: "1.2.3".into(),
                phone_server_id: "sid".into(),
                ssh: crate::peertunnel::SshTarget {
                    host: "198.51.100.7".into(),
                    user: "root".into(),
                    ..Default::default()
                },
                wake: vec![
                    json!({ "mac": "a4:83:e7:0b:1c:ff", "ip": "192.168.1.5", "broadcast": "192.168.1.255" }),
                ],
            }],
            joined: Vec::new(),
            forgets: vec![crate::peerclient::PendingForget {
                peer: PeerEntry {
                    device_id: "old".into(),
                    token: "gone".into(),
                    ..Default::default()
                },
                since: 5,
                next_try: 6,
                attempts: 2,
            }],
        };
        let s = serde_json::to_string(&cfg).unwrap();
        let back: PeerConfig = serde_json::from_str(&s).unwrap();
        assert_eq!(back.host.port, 9100);
        assert!(back.host.enabled && back.host.lan);
        assert_eq!(back.host.before_invite, cfg.host.before_invite);
        assert_eq!(back.host.bind_address, "100.64.0.5");
        // An SSH-reached peer must survive a round-trip: losing it would silently
        // turn a tunnelled host into one lpm tries to dial directly.
        assert_eq!(back.peers[0].ssh.destination(), "root@198.51.100.7");
        assert_eq!(back.peers[0].version, "1.2.3");
        // A Linux desktop must not come back as a host to be installed over.
        assert_eq!(back.peers[0].headless, Some(false));
        assert_eq!(back.peers[0].time_zone, cfg.peers[0].time_zone);
        assert_eq!(back.peers[0].phone_server_id, "sid");
        assert_eq!(back.peers[0].wake[0]["ip"], "192.168.1.5");
        assert_eq!(back.peers[0].addrs, ["192.168.1.5"]);
        assert_eq!(back.host.devices[0].slug_assigned, "abcd1234");
        assert_eq!(back.peers.len(), 1);
        assert_eq!(back.peers[0].slug, "beefcafe");
        assert_eq!(back.peers[0].token, "secret");
        assert_eq!(back.peers[0].tls_fp.as_deref(), Some("deadbeef"));
        assert!(back.peers[0].enabled);
        assert!(back.peers[0].auto_sync);
        assert_eq!(back.peers[0].auto_sync_at, 9);
        // A removal is told to its machine across restarts, and one this machine
        // made is still answered as such.
        assert_eq!(back.host.revoked, ["d0"]);
        assert_eq!(back.forgets[0].peer.token, "gone");
        assert_eq!(back.forgets[0].attempts, 2);
    }

    // Old peer.json (or a hand-written one) without the peer `enabled` field must
    // default it to true, not false, so a stored peer still connects. A pre-Phase-3
    // file also lacks `tlsFp`, which must load as None (pin on first authed connect).
    // A pre-Phase-4 file lacks `autoSync`, which must load as false (opt-in).
    #[test]
    fn peer_entry_enabled_defaults_true() {
        let json = r#"{ "peers": [{ "slug": "aa", "host": "h", "port": 1 }] }"#;
        let cfg: PeerConfig = serde_json::from_str(json).unwrap();
        assert!(cfg.peers[0].enabled);
        assert!(cfg.peers[0].tls_fp.is_none());
        assert!(!cfg.peers[0].auto_sync);
        assert!(cfg.peers[0].headless.is_none());
    }

    #[test]
    fn ct_eq_matches_only_identical() {
        assert!(ct_eq(b"abc", b"abc"));
        assert!(!ct_eq(b"abc", b"abd"));
        assert!(!ct_eq(b"abc", b"ab"));
    }

    #[test]
    fn code_normalization_ignores_dashes_and_case() {
        assert_eq!(normalize_code("ab12-CD34"), "AB12CD34");
        assert_eq!(normalize_code(" a b "), "AB");
    }

    #[test]
    fn slug_is_8_lowercase_hex_and_unique() {
        let existing = vec![PeerDevice {
            slug_assigned: "00000000".into(),
            ..Default::default()
        }];
        let s = gen_slug(&existing);
        assert_eq!(s.len(), 8);
        assert!(s
            .chars()
            .all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase()));
        assert_ne!(s, "00000000");
    }

    #[test]
    fn effective_port_defaults_to_8766() {
        assert_eq!(effective_port(0), 8766);
        assert_eq!(effective_port(9000), 9000);
    }

    #[test]
    fn denylist_blocks_meta_and_role_commands_allows_project_ops() {
        assert!(is_denied("peer_add"));
        // The `remotePair` frame exists precisely so this stays shut: a peer gets
        // the one pairing call it needs through a dedicated, Rust-side path, and
        // never a way to drive the rest of the mobile server.
        assert!(is_denied("remote_start_pairing"));
        // A paired machine must never switch this one's tailnet off or sign it out.
        assert!(is_denied("tailnet_set_enabled"));
        assert!(is_denied("tailnet_sign_out"));
        assert!(is_denied("save_settings"));
        assert!(is_denied("install_update"));
        assert!(is_denied("cancel_update"));
        assert!(is_denied("open_browser"));
        assert!(is_denied("pick_in_browser"));
        assert!(is_denied("open_in"));
        assert!(is_denied("open_file_in_editor"));
        assert!(is_denied("open_path_in_default_app"));
        assert!(is_denied("reveal_in_finder"));
        assert!(is_denied("notes_save_attachment"));
        assert!(is_denied("notes_save_attachment_data"));
        assert!(is_denied("download_project_file"));
        assert!(is_denied("cancel_file_download"));
        assert!(!is_denied("start_claude_login"));
        assert!(!is_denied("set_claude_pool"));
        // Control-ownership forgery and global host mutators must be blocked.
        assert!(is_denied("terminal_claim_control"));
        assert!(is_denied("terminal_present_control"));
        assert!(is_denied("terminal_unpresent_control"));
        assert!(is_denied("save_groups"));
        assert!(is_denied("reorder_projects"));
        assert!(is_denied("save_composer_actions"));
        assert!(is_denied("save_generators"));
        assert!(is_denied("save_generator_icon"));
        assert!(is_denied("save_work_statuses"));
        assert!(is_denied("save_terminals"));
        assert!(is_denied("stop_all"));
        // This machine's other paired computers are never the asking Mac's to list.
        assert!(is_denied("agent_mention_computers"));
        // The one installer a peer may run, and the status call that decides
        // whether to offer it. Every other installer stays blocked.
        assert!(!is_denied("install_agent_skill"));
        assert!(!is_denied("agent_skill_status"));
        assert!(is_denied("install_cli"));
        assert!(is_denied("uninstall_app"));
        // Project-scoped operations flow through to the webview dispatcher.
        assert!(!is_denied("list_projects"));
        assert!(!is_denied("git_status"));
        assert!(!is_denied("start_project"));
        assert!(!is_denied("run_action"));
        assert!(!is_denied("start_terminal"));
        assert!(!is_denied("save_repo_config"));
        assert!(!is_denied("save_global_config"));
        // ...and so are its own phone and Tailscale settings, but not pairing.
        assert!(!is_denied("remote_state"));
        assert!(!is_denied("remote_revoke_device"));
        assert!(!is_denied("remote_tab_phones"));
        assert!(!is_denied("remote_open_on_phone"));
        assert!(is_denied("unclaimed_terminals"));
        assert!(is_denied("adopt_terminal"));
        assert!(is_denied("show_terminal"));
        assert!(!is_denied("tailnet_sign_in"));
        assert!(is_denied("remote_start_pairing"));
        assert!(is_denied("tailnet_debug"));
    }

    #[test]
    fn pairing_value_is_null_without_a_code() {
        let mut cfg = HostConfig::default();
        assert!(pairing_value(&cfg).is_null());
        cfg.pairing_code = "AB12-CD34".into();
        let v = pairing_value(&cfg);
        assert_eq!(v.get("code").and_then(Value::as_str), Some("AB12-CD34"));
        assert!(v.get("hosts").and_then(Value::as_array).is_some());
    }

    #[test]
    fn pairs_through_nonblocking_listener() {
        let _guard = TEST_CFG_GUARD.lock().unwrap();
        let tmp = std::env::temp_dir().join(format!("lpm-peer-test-{}.json", std::process::id()));
        *TEST_CONFIG_PATH.lock().unwrap() = Some(tmp.clone());

        let hub = PeerHub::default();
        hub.inner.config.lock().unwrap().host.pairing_code = "AAAA-BBBB".to_string();
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        listener.set_nonblocking(true).unwrap(); // reproduce accept_loop
        let addr = listener.local_addr().unwrap();

        let hub2 = hub.clone();
        let server = std::thread::spawn(move || loop {
            match listener.accept() {
                Ok((stream, _)) => {
                    let _ = stream.set_nonblocking(false); // the macOS O_NONBLOCK fix
                    let mut ws = accept_ws(stream).expect("server handshake");
                    // Drive just the pairing handshake (no AppHandle needed).
                    let txt = loop {
                        match ws.read() {
                            Ok(m) if m.is_text() => break m.to_text().unwrap().to_string(),
                            Ok(_) => continue,
                            Err(_) => return None,
                        }
                    };
                    let v: Value = serde_json::from_str(&txt).unwrap();
                    let code = v.get("code").and_then(Value::as_str).unwrap_or_default();
                    let name = v.get("name").and_then(Value::as_str).unwrap_or("Mac");
                    let platform = v
                        .get("platform")
                        .and_then(Value::as_str)
                        .unwrap_or_default();
                    let paired = pair_device(&hub2, code, name, platform, None);
                    if let Some((id, token, slug)) = &paired {
                        let _ = ws.send(Message::text(
                            json!({ "t": "paired", "deviceId": id, "token": token, "slug": slug })
                                .to_string(),
                        ));
                    }
                    return paired;
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(10));
                }
                Err(_) => return None,
            }
        });

        let (mut c, _) = tungstenite::connect(format!("ws://{addr}/")).expect("client connect");
        c.send(Message::text(
            json!({ "t": "pair", "code": "AAAA-BBBB", "name": "Laptop" }).to_string(),
        ))
        .unwrap();
        let reply = c.read().expect("no reply frame");
        let paired = server.join().unwrap();

        *TEST_CONFIG_PATH.lock().unwrap() = None;
        let _ = std::fs::remove_file(&tmp);

        assert!(
            paired.is_some(),
            "pair_device returned None through a non-blocking listener"
        );
        let text = reply.to_text().unwrap();
        assert!(text.contains("paired"), "expected paired, got: {text}");
        assert!(text.contains("slug"), "paired reply must carry a slug");
    }

    #[test]
    fn a_first_message_too_long_to_be_a_sign_in_is_dropped() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let client = std::thread::spawn(move || {
            let (mut c, _) = tungstenite::connect(format!("ws://{addr}/")).unwrap();
            let _ = c.send(Message::text(
                json!({ "t": "auth", "pad": "x".repeat(crate::wslimit::SIGN_IN_MESSAGE) })
                    .to_string(),
            ));
        });
        let mut ws = accept_ws(listener.accept().unwrap().0).expect("server handshake");
        assert!(matches!(ws.read(), Err(WsError::Capacity(_))));
        client.join().unwrap();
    }

    // A Mac asking a host to show its phone-pairing QR. The host arms the code
    // itself — its addresses and its certificate are what the phone must reach and
    // pin — and answers on the ordinary out-queue, so the reply is a plain
    // `result` the client's pending map already resolves.
    #[test]
    fn remote_pair_answers_with_the_hosts_qr_payload() {
        let _guard = crate::remotestore::TEST_CONFIG_PATH_GUARD
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let dir = tempfile::tempdir().unwrap();
        *crate::remotestore::TEST_CONFIG_PATH.lock().unwrap() =
            Some(dir.path().join("remote.json"));

        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let server = std::thread::spawn(move || {
            let (stream, _) = listener.accept().unwrap();
            let mut ws = accept_ws(stream).expect("server handshake");
            let txt = loop {
                match ws.read() {
                    Ok(m) if m.is_text() => break m.to_text().unwrap().to_string(),
                    Ok(_) => continue,
                    Err(_) => return,
                }
            };
            let v: Value = serde_json::from_str(&txt).unwrap();
            let (tx, rx) = mpsc::sync_channel::<String>(OUT_QUEUE);
            let hub = crate::remote::RemoteHub::default();
            handle_remote_pair(&tx, &v, || crate::remote::arm_pairing_payload(&hub, true));
            let _ = ws.send(Message::text(rx.recv().expect("no reply queued")));
        });

        let (mut c, _) = tungstenite::connect(format!("ws://{addr}/")).expect("client connect");
        c.send(Message::text(
            json!({ "t": "remotePair", "reqId": 7 }).to_string(),
        ))
        .unwrap();
        let reply = c.read().expect("no reply frame");
        let joined = server.join();

        *crate::remotestore::TEST_CONFIG_PATH.lock().unwrap() = None;
        joined.expect("host thread panicked");

        let v: Value = serde_json::from_str(reply.to_text().unwrap()).unwrap();
        assert_eq!(v.get("t").and_then(Value::as_str), Some("result"));
        assert_eq!(v.get("reqId").and_then(Value::as_u64), Some(7));
        assert_eq!(v.get("ok").and_then(Value::as_bool), Some(true), "{v}");
        let value = v.get("value").expect("no value");
        let code = value
            .get("code")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let url = value.get("url").and_then(Value::as_str).unwrap_or_default();
        assert!(!code.is_empty(), "no pairing code in {value}");
        assert!(
            url.starts_with("lpm://pair?"),
            "expected a pairing url, got: {url}"
        );
        assert!(
            url.contains(&format!("c={code}")),
            "the url must carry the code that was armed: {url}"
        );
        assert!(
            value.get("hosts").and_then(Value::as_array).is_some(),
            "the phone needs the host's own addresses: {value}"
        );
    }

    // The frame is the whole reason `remote_*` can stay denied on the generic
    // invoke path, so a failure has to arrive as a failed result rather than
    // nothing at all — a client that hears nothing just waits out its timeout.
    #[test]
    fn a_failed_remote_pair_still_answers() {
        let (tx, rx) = mpsc::sync_channel::<String>(OUT_QUEUE);
        handle_remote_pair(&tx, &json!({ "t": "remotePair", "reqId": 3 }), || {
            Err("the mobile settings were not saved".into())
        });
        let v: Value = serde_json::from_str(&rx.recv().expect("no reply queued")).unwrap();
        assert_eq!(v.get("ok").and_then(Value::as_bool), Some(false));
        assert_eq!(v.get("reqId").and_then(Value::as_u64), Some(3));
        assert_eq!(
            v.get("value").and_then(Value::as_str),
            Some("the mobile settings were not saved")
        );
    }

    // Off this list the client never sends the frame, and the Mac asking for a
    // headless host's QR is told to update lpm on a host that is already current.
    #[test]
    fn remote_pair_is_advertised_in_ready() {
        assert!(HOST_FEATURES.contains(&REMOTE_PAIR_FEATURE));
    }

    // Off this list the asking Mac tells the user to update a host that already
    // shares its settings — the first flag with a Mac from before every setting
    // was shared, the second with one since.
    #[test]
    fn host_settings_are_advertised_in_ready() {
        assert!(HOST_FEATURES.contains(&crate::peersettings::HOST_SETTINGS_FEATURE));
        assert!(HOST_FEATURES.contains(&crate::peersettings::ALL_HOST_SETTINGS_FEATURE));
    }

    // Off this list a paired computer asks for an update instead of setting videos
    // up here; with a shorter wait it says a part failed that is still installing.
    #[test]
    fn a_video_setup_is_offered_and_waited_for() {
        assert!(HOST_FEATURES.contains(&crate::video_setup::FEATURE));
        assert_eq!(
            dispatch_timeout("video_setup_install"),
            crate::video_setup::LONGEST_INSTALL
        );
        assert_eq!(dispatch_timeout("video_setup_check"), DISPATCH_TIMEOUT);
    }

    // Off this list a Mac shows this host's projects unfiled; without the event
    // it keeps showing the folders as they were when it connected.
    #[test]
    fn host_folders_are_advertised_and_kept_fresh() {
        assert!(HOST_FEATURES.contains(&crate::hostfolders::HOST_FOLDERS_FEATURE));
        assert!(HOST_FEATURES.contains(&crate::hostfolders::HOST_FOLDER_FOLDS_FEATURE));
        assert!(FORWARDED_EVENTS.contains(&"sidebar-changed"));
    }

    // A Mac showing a copy here only hears it's gone, and what it came from, through this.
    #[test]
    fn a_removed_project_is_named_to_a_mac_showing_it() {
        assert!(FORWARDED_EVENTS.contains(&"project-removed"));
    }

    // Off this list a Mac showing an SSH project of this host's never hears that
    // one of its ports forwarded on its own.
    #[test]
    fn ssh_auto_forwards_reach_a_mac_showing_the_project() {
        assert!(FORWARDED_EVENTS.contains(&"port-auto-forwarded"));
        assert!(FORWARDED_EVENTS.contains(&"port-forward-failed"));
    }

    // Off this list a Mac can't save this host's shared automations; without the
    // events its Automations view goes stale until something else refreshes it.
    #[test]
    fn host_jobs_are_advertised_and_kept_fresh() {
        assert!(HOST_FEATURES.contains(&crate::hostjobs::HOST_JOBS_FEATURE));
        assert!(FORWARDED_EVENTS.contains(&"job-status"));
        assert!(FORWARDED_EVENTS.contains(&"job-seen"));
    }

    // Off this list no Mac can update lpm here; on it where lpm can't replace
    // itself, the asking Mac would offer an update that can only fail.
    #[test]
    fn self_update_is_advertised_where_lpm_updates_itself() {
        assert_eq!(
            host_features().contains(&crate::peerupdate::SELF_UPDATE_FEATURE),
            cfg!(target_os = "macos")
        );
    }

    #[test]
    fn a_path_on_another_machine_is_never_relayed() {
        let marked = "/@peer-abcd1234/srv/a.pdf";
        assert!(names_a_paired_machine(&json!({ "path": marked })));
        assert!(names_a_paired_machine(
            &json!({ "paths": ["/srv/b", marked] })
        ));
        assert!(names_a_paired_machine(
            &json!({ "opts": { "files": [{ "path": marked }] } })
        ));
        assert!(!names_a_paired_machine(
            &json!({ "path": "/srv/a.pdf", "max": 3 })
        ));
        assert!(!names_a_paired_machine(
            &json!({ "id": "peer-abcd1234-web" })
        ));
    }

    // Off this list a Mac reads this host's files in one 8 MB frame.
    #[test]
    fn file_range_is_advertised_in_ready() {
        assert!(HOST_FEATURES.contains(&crate::peerread::FILE_RANGE_FEATURE));
    }

    #[test]
    fn gen_sas_is_six_decimal_digits() {
        for _ in 0..64 {
            let s = gen_sas();
            assert_eq!(s.len(), 6, "sas must be 6 chars: {s}");
            assert!(
                s.chars().all(|c| c.is_ascii_digit()),
                "sas must be digits: {s}"
            );
        }
    }

    // Minting an invite must not widen the listener by itself. A headless host can
    // sit on a public IP with no firewall, where binding every interface would put
    // the peer port on the open internet — and it is usually reached through a
    // tunnel to loopback anyway. Only an explicit `--lan` asks for that; the
    // Another computer screen passes true because two Macs need the LAN to find
    // each other.
    #[test]
    fn arming_a_code_only_opens_the_listener_when_asked() {
        let mut cfg = PeerConfig::default();
        assert_eq!(bind_address(&cfg.host), LOOPBACK);

        let port = arm_pairing_code(&mut cfg, "AAAA-BBBB", None);
        assert_eq!(cfg.host.pairing_code, "AAAA-BBBB");
        assert!(cfg.host.enabled, "hosting still has to come on");
        assert_eq!(
            bind_address(&cfg.host),
            LOOPBACK,
            "no bind argument must leave the listener alone"
        );
        assert_eq!(port, DEFAULT_PORT);

        arm_pairing_code(&mut cfg, "CCCC-DDDD", Some(ALL_INTERFACES));
        assert_eq!(bind_address(&cfg.host), ALL_INTERFACES);
    }

    #[test]
    fn keep_awake_holds_for_other_computers_while_allow_control_is_on() {
        let hub = PeerHub::default();
        arm_pairing_code(&mut hub.inner.config.lock().unwrap(), "AAAA-BBBB", None);
        sync_keep_awake(&hub);
        assert!(crate::keepawake::allows_computers());

        hub.inner.config.lock().unwrap().host.enabled = false;
        sync_keep_awake(&hub);
        assert!(!crate::keepawake::allows_computers());
    }

    // Once the user has opened it up, minting another invite must not quietly
    // close it again — that would break a working LAN pairing mid-flow.
    #[test]
    fn arming_a_code_never_closes_an_already_open_listener() {
        let mut cfg = PeerConfig::default();
        cfg.host.lan = true;
        arm_pairing_code(&mut cfg, "AAAA-BBBB", None);
        assert_eq!(bind_address(&cfg.host), ALL_INTERFACES);
    }

    // The whole point of the address: a server on a public IP can be reachable
    // over its tailnet without also answering the open internet.
    #[test]
    fn an_explicit_address_beats_the_lan_bool() {
        let mut cfg = PeerConfig::default();
        cfg.host.lan = true;
        cfg.host.bind_address = "100.64.0.5".into();
        assert_eq!(bind_address(&cfg.host), "100.64.0.5");

        arm_pairing_code(&mut cfg, "AAAA-BBBB", Some("100.64.0.5"));
        assert_eq!(bind_address(&cfg.host), "100.64.0.5");
        assert!(
            cfg.host.lan,
            "the old bool tracks 'not loopback' for the pane"
        );
    }

    // A config written before bind_address existed must behave exactly as it did.
    #[test]
    fn an_old_config_still_binds_by_the_bool() {
        let mut cfg = PeerConfig::default();
        assert_eq!(bind_address(&cfg.host), LOOPBACK);
        cfg.host.lan = true;
        assert_eq!(bind_address(&cfg.host), ALL_INTERFACES);
    }

    // An invite is a thing someone pastes on another machine: offering an address
    // the listener isn't on hands them a token that cannot connect.
    #[test]
    fn an_invite_offers_only_the_address_actually_bound() {
        let mut cfg = HostConfig {
            bind_address: "100.64.0.5".into(),
            ..Default::default()
        };
        assert_eq!(invite_hosts(&cfg), vec!["100.64.0.5".to_string()]);

        cfg.bind_address = String::new();
        assert_eq!(invite_hosts(&cfg), vec![LOOPBACK.to_string()]);

        // Every interface is the one case where several addresses may work.
        cfg.lan = true;
        assert_eq!(invite_hosts(&cfg), candidate_hosts());
    }

    // The joining Mac decodes this with src/peer/invite.ts, which has the matching
    // literal in its own test. If these two ever drift, a headless host mints
    // invites nobody can paste.
    #[test]
    fn encode_invite_matches_the_typescript_format() {
        let invite = encode_invite(&json!({
            "code": "AB12-CD34",
            "port": 8766u64,
            "hosts": ["10.0.0.5", "100.64.0.5"],
            "fp": "deadbeef",
        }));
        assert_eq!(
            invite,
            "lpm-pair:eyJjIjoiQUIxMi1DRDM0IiwiZiI6ImRlYWRiZWVmIiwiaCI6WyIxMC4wLjAuNSIsIjEwMC42NC4wLjUiXSwicCI6ODc2NiwidiI6Mn0"
        );
    }

    // An unpinned host (no identity yet) must not emit `f: ""` — v1 invites omit
    // the key entirely, and a joiner that sees an empty fingerprint would pin junk.
    #[test]
    fn encode_invite_omits_an_empty_fingerprint() {
        let invite = encode_invite(&json!({
            "code": "AB12-CD34", "port": 8766u64, "hosts": ["10.0.0.5"], "fp": "",
        }));
        let encoded = invite.strip_prefix("lpm-pair:").expect("prefix");
        use base64::Engine;
        let json = base64::engine::general_purpose::URL_SAFE_NO_PAD
            .decode(encoded)
            .expect("base64url");
        let v: Value = serde_json::from_slice(&json).expect("json");
        assert!(v.get("f").is_none());
        assert_eq!(v.get("v").and_then(Value::as_u64), Some(2));
    }

    #[test]
    fn mint_device_keeps_pairing_code_while_pair_device_clears_it() {
        let _guard = TEST_CFG_GUARD.lock().unwrap();
        let tmp = std::env::temp_dir().join(format!("lpm-peer-mint-{}.json", std::process::id()));
        *TEST_CONFIG_PATH.lock().unwrap() = Some(tmp.clone());

        let hub = PeerHub::default();
        {
            let mut cfg = hub.inner.config.lock().unwrap();
            cfg.host.host_id = "host-xyz".into();
            cfg.host.pairing_code = "AAAA-BBBB".into();
        }

        // A tap-to-approve mint never consumes the outstanding code.
        let (id, token, slug) = mint_device(&hub, "Laptop", "macos", None);
        assert!(!id.is_empty() && !token.is_empty() && slug.len() == 8);
        assert_eq!(hub.host_config().pairing_code, "AAAA-BBBB");
        assert_eq!(hub.host_config().devices.len(), 1);

        // It starts as this machine starts every device; off stays off below.
        assert_eq!(
            hub.host_config().devices[0].agent_files,
            agentfiles::starting_policy()
        );
        hub.inner.config.lock().unwrap().host.devices[0].agent_files = Default::default();

        // A code-based pair still consumes it, and records what the joiner is.
        assert!(pair_device(&hub, "AAAA-BBBB", "Studio", "linux", None).is_some());
        assert!(hub.host_config().pairing_code.is_empty());
        assert_eq!(hub.host_config().devices.len(), 2);
        assert_eq!(hub.host_config().devices[1].platform, "linux");

        // A Mac pairing again replaces its record here and keeps its slug.
        let (again, _, again_slug) = mint_device(&hub, "Laptop", "macos", Some(&id));
        assert_eq!(again_slug, slug);
        assert_eq!(hub.host_config().devices.len(), 2);
        assert!(hub.host_config().devices.iter().any(|d| d.id == again));
        assert!(hub.host_config().devices.iter().all(|d| d.id != id));
        let again = hub
            .host_config()
            .devices
            .into_iter()
            .find(|d| d.id == again);
        assert!(again.unwrap().agent_files.is_off());

        *TEST_CONFIG_PATH.lock().unwrap() = None;
        let _ = std::fs::remove_file(&tmp);
    }

    #[test]
    fn pair_request_resolve_delivers_decision_and_removes_entry() {
        let hub = PeerHub::default();
        let (id, sas, rx) = hub.begin_pair_request("Laptop").unwrap();
        assert_eq!(sas.len(), 6);
        assert_eq!(hub.inner.pair_requests.lock().unwrap().len(), 1);
        hub.resolve_pair_request(&id, true, true);
        let decision = rx.recv().expect("decision delivered");
        assert!(decision.accept && decision.reciprocal);
        assert!(hub.inner.pair_requests.lock().unwrap().is_empty());
    }

    #[test]
    fn remove_pair_request_drops_pending_on_requester_disconnect() {
        let hub = PeerHub::default();
        let (id, _sas, _rx) = hub.begin_pair_request("Laptop").unwrap();
        assert_eq!(hub.inner.pair_requests.lock().unwrap().len(), 1);
        hub.remove_pair_request(&id);
        assert!(hub.inner.pair_requests.lock().unwrap().is_empty());
    }

    fn with_test_config(name: &str, test: impl FnOnce(&PeerHub)) {
        let _guard = TEST_CFG_GUARD.lock().unwrap_or_else(|e| e.into_inner());
        let tmp = std::env::temp_dir().join(format!("lpm-peer-{name}-{}.json", std::process::id()));
        *TEST_CONFIG_PATH.lock().unwrap() = Some(tmp.clone());
        test(&PeerHub::default());
        *TEST_CONFIG_PATH.lock().unwrap() = None;
        let _ = std::fs::remove_file(&tmp);
    }

    fn refusal(hub: &PeerHub, id: &str) -> String {
        let v: Value = serde_json::from_str(&auth_refusal(hub, id)).unwrap();
        v["error"].as_str().unwrap_or_default().to_string()
    }

    // Removed on the Another computer screen here, the other machine is told so
    // when it next signs in, and drops this one from its own list.
    #[test]
    fn a_machine_removed_here_hears_it_was_revoked() {
        with_test_config("revoked", |hub| {
            let (id, _, _) = mint_device(hub, "Laptop", "macos", None);
            remove_device(hub, &id, true).unwrap();
            assert!(!hub.device_exists(&id));
            assert_eq!(refusal(hub, &id), REVOKED);
            assert_eq!(load_config().host.revoked, [id]);
        });
    }

    // An invite pasted into the machine that made it would pair it with itself.
    #[test]
    fn a_machine_is_refused_its_own_invite() {
        with_test_config("own-invite", |hub| {
            hub.inner.config.lock().unwrap().host.host_id = "47161a3f-host".into();
            assert!(is_own(
                hub,
                &json!({ "t": "pair", "hostId": "47161a3f-host" })
            ));
            assert!(!is_own(
                hub,
                &json!({ "t": "pair", "hostId": "c70a0704-other" })
            ));
            // One too old to say who it is can't be told apart, and pairs as before.
            assert!(!is_own(hub, &json!({ "t": "pair" })));
        });
    }

    #[test]
    fn turning_control_off_withdraws_the_waiting_invite() {
        let mut host = HostConfig {
            enabled: true,
            lan: true,
            port: 32302,
            pairing_code: "0D8B-B028".into(),
            ..HostConfig::default()
        };
        assert_eq!(set_host(&mut host, true, 32302, true), None);
        assert_eq!(host.pairing_code, "0D8B-B028");
        assert_eq!(set_host(&mut host, false, 32302, true), None);
        assert!(host.pairing_code.is_empty());
    }

    // A machine that let go of this one itself (`forget`) has nothing to drop.
    #[test]
    fn a_machine_that_removed_itself_hears_only_unauthorized() {
        with_test_config("forgot", |hub| {
            let (id, _, _) = mint_device(hub, "Laptop", "macos", None);
            remove_device(hub, &id, false).unwrap();
            assert!(!hub.device_exists(&id));
            assert_eq!(refusal(hub, &id), "unauthorized");
            assert_eq!(refusal(hub, ""), "unauthorized");
        });
    }

    #[test]
    fn only_the_latest_removals_are_remembered() {
        let mut host = HostConfig::default();
        for i in 0..REVOKED_DEVICES_MAX + 3 {
            host.revoke(&format!("d{i}"));
        }
        host.revoke("d10");
        host.revoke("");
        assert_eq!(host.revoked.len(), REVOKED_DEVICES_MAX);
        assert_eq!(host.revoked.first().map(String::as_str), Some("d3"));
    }

    // Anyone on the network can ask, and each request is a dialog here.
    #[test]
    fn only_a_few_pair_requests_wait_at_once() {
        let hub = PeerHub::default();
        let waiting: Vec<_> = (0..MAX_PAIR_REQUESTS)
            .map(|_| hub.begin_pair_request("Laptop").expect("room to wait"))
            .collect();
        assert!(hub.begin_pair_request("Laptop").is_none());
        hub.remove_pair_request(&waiting[0].0);
        assert!(hub.begin_pair_request("Laptop").is_some());
    }

    // Drive the tap-to-approve wire path over a real socket, exercising the real
    // begin/resolve/mint hub methods (only the AppHandle emit/window glue in
    // handle_pair_request is omitted — it needs a Tauri app). `accept` toggles the
    // approve vs deny branch.
    fn run_pair_request_socket(accept: bool) -> Value {
        let _guard = TEST_CFG_GUARD.lock().unwrap();
        let tmp =
            std::env::temp_dir().join(format!("lpm-peer-req-{}-{accept}.json", std::process::id()));
        *TEST_CONFIG_PATH.lock().unwrap() = Some(tmp.clone());

        let hub = PeerHub::default();
        hub.inner.config.lock().unwrap().host.host_id = "host-xyz".to_string();
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        listener.set_nonblocking(true).unwrap();
        let addr = listener.local_addr().unwrap();

        let hub2 = hub.clone();
        let server = std::thread::spawn(move || loop {
            match listener.accept() {
                Ok((stream, _)) => {
                    let _ = stream.set_nonblocking(false);
                    let mut ws = accept_ws(stream).expect("server handshake");
                    let txt = loop {
                        match ws.read() {
                            Ok(m) if m.is_text() => break m.to_text().unwrap().to_string(),
                            Ok(_) => continue,
                            Err(_) => return,
                        }
                    };
                    let v: Value = serde_json::from_str(&txt).unwrap();
                    let name = v.get("name").and_then(Value::as_str).unwrap_or("Mac");
                    let (id, sas, rx) = hub2.begin_pair_request(name).unwrap();
                    let _ = ws.send(Message::text(
                        json!({ "t": "pairPending", "sas": sas }).to_string(),
                    ));
                    hub2.resolve_pair_request(&id, accept, false);
                    let decision = rx.recv().expect("decision");
                    hub2.remove_pair_request(&id);
                    if decision.accept {
                        let (dev, token, slug) = mint_device(&hub2, name, "macos", None);
                        let _ = ws.send(Message::text(
                            json!({ "t": "paired", "deviceId": dev, "token": token, "slug": slug,
                                "hostName": machine_name(), "hostId": hub2.host_id(), "reciprocal": false })
                            .to_string(),
                        ));
                    } else {
                        let _ = ws.send(Message::text(
                            json!({ "t": "error", "error": "pairing declined" }).to_string(),
                        ));
                    }
                    return;
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(10));
                }
                Err(_) => return,
            }
        });

        let (mut c, _) = tungstenite::connect(format!("ws://{addr}/")).expect("client connect");
        c.send(Message::text(
            json!({ "t": "pairRequest", "name": "Laptop" }).to_string(),
        ))
        .unwrap();
        let pending: Value = serde_json::from_str(c.read().unwrap().to_text().unwrap()).unwrap();
        assert_eq!(
            pending.get("t").and_then(Value::as_str),
            Some("pairPending")
        );
        assert_eq!(
            pending.get("sas").and_then(Value::as_str).map(str::len),
            Some(6)
        );
        let reply: Value = serde_json::from_str(c.read().unwrap().to_text().unwrap()).unwrap();
        server.join().unwrap();

        *TEST_CONFIG_PATH.lock().unwrap() = None;
        let _ = std::fs::remove_file(&tmp);
        reply
    }

    #[test]
    fn pair_request_approve_replies_paired_with_host_id() {
        let reply = run_pair_request_socket(true);
        assert_eq!(reply.get("t").and_then(Value::as_str), Some("paired"));
        assert!(reply
            .get("deviceId")
            .and_then(Value::as_str)
            .is_some_and(|s| !s.is_empty()));
        assert!(reply
            .get("token")
            .and_then(Value::as_str)
            .is_some_and(|s| !s.is_empty()));
        assert_eq!(
            reply.get("slug").and_then(Value::as_str).map(str::len),
            Some(8)
        );
        assert_eq!(
            reply.get("hostId").and_then(Value::as_str),
            Some("host-xyz")
        );
    }

    #[test]
    fn pair_request_deny_replies_pairing_declined() {
        let reply = run_pair_request_socket(false);
        assert_eq!(reply.get("t").and_then(Value::as_str), Some("error"));
        assert_eq!(
            reply.get("error").and_then(Value::as_str),
            Some("pairing declined")
        );
    }

    // Nobody is at a headless host to tap Accept, so the requester hears at once
    // instead of waiting out the approval window against an unseen dialog.
    #[test]
    fn a_headless_host_refuses_pair_requests_at_once() {
        assert!(pair_request_refusal(true).is_none());
        let frame = pair_request_refusal(false).expect("a headless host must refuse");
        assert_eq!(frame.get("t").and_then(Value::as_str), Some("error"));
        let message = frame
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or_default();
        assert!(message.contains("pairing code"), "{message}");
    }
}
