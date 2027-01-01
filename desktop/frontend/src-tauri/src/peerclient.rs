// Mac-to-Mac peer client connection manager.
//
// The client half of "Connections": for every remote machine this Mac has paired
// with (persisted in ~/.lpm/peer.json, shared with peer.rs), it keeps one
// WebSocket connection open, auto-reconnecting with backoff while the peer is
// enabled. Commands the frontend router marks for a peer arrive here as
// `peer_invoke` and are forwarded over that connection; the reply is correlated
// by reqId. Terminal output the host streams back is re-emitted locally under the
// prefixed event names the mirrored ProjectDetail already listens on, and
// forwarded global events are re-emitted on a per-peer wrapper channel.
//
// Style matches the rest of the codebase: std::thread + blocking tungstenite, one
// thread per connection, no tokio in the connection path.
use crate::linkwatch::{nothing_yet, InboundWatch, Pace, Woke, WAKE};
use crate::hostautoupdate::HostWork;
use crate::peer::{self, PeerEntry, SharedConfig, LAST_FRAME_GRACE};
use crate::rt::AppHandle;
use crate::sys::MACHINE;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::io::{self, Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{self, SyncSender, TryRecvError, TrySendError};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager, State};
use tungstenite::{Error as WsError, Message, WebSocket};

mod address;
mod agentfiles;
mod bothways;
mod hostport;
mod moved;
mod pairqr;
mod phone;
mod removal;
mod share;
pub(crate) mod syncswitch;
mod wake;
pub(crate) use address::{peer_check_ssh_address, peer_set_ssh_address};
pub(crate) use agentfiles::{
    computers, names_computer, peer_agent_files_set, reach_name, take_computer, Computer,
};
pub(crate) use phone::PhoneChannelError;
pub use removal::take_peer_removals;
pub(crate) use removal::PendingForget;
use removal::Tell;
pub(crate) use share::{
    peer_joined_shares, peer_share_ask_type, peer_share_join, peer_share_join_cancel,
    peer_share_leave, JoinedShare,
};
pub(crate) use syncswitch::peer_set_auto_sync;
pub(crate) use wake::peer_wake;

const POLL: Duration = Duration::from_millis(25);
/// How long the host stays quiet before the loop stops reading the socket
/// itself (see `connect_session`): longer than the gaps in a stream.
const LINGER: Duration = Duration::from_millis(250);
const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(10);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(3); // per-candidate dial cap when pairing
const PAIR_REQUEST_WINDOW: Duration = Duration::from_secs(150); // wait for the other Mac to approve
const INVOKE_GRACE: Duration = Duration::from_secs(5); // past the host's own deadline, so its error comes back
const PAIRING_CANCELLED: &str = "pairing cancelled"; // this and the next get their words in src/peer/pairingError.ts
const PAIRING_HUNG_UP: &str = "pairing connection closed";
const SYNC_TIMEOUT: Duration = Duration::from_secs(60); // digest / fetch round-trip
const SYNC_APPLY_TIMEOUT: Duration = Duration::from_secs(180); // an older host snapshots all of ~/.lpm first
pub(crate) const IGNORED_SYNC_UNSUPPORTED: &str =
    "the other computer needs a newer lpm to sync files";
const REMOTE_PAIR_TIMEOUT: Duration = Duration::from_secs(20); // arm a code + render its QR
const REMOTE_PAIR_UNSUPPORTED: &str = "this host needs to update lpm to show its pairing code";
/// A reachability failure rather than a refusal — a follower retries these with
/// backoff instead of pausing.
pub(crate) const PEER_NOT_CONNECTED: &str = "peer not connected";
pub(crate) const PEER_DISCONNECTED: &str = "peer disconnected";
pub(crate) const PEER_REQUEST_TIMED_OUT: &str = "peer request timed out";
const PEER_TURNED_OFF: &str = "peer turned off";
const PEER_REMOVED: &str = "peer removed";
/// The slug is of no machine paired now.
pub(crate) const PEER_UNKNOWN: &str = "unknown peer";

/// Whether a request failed with `error` because the connection went: lost, or
/// ended by the user here.
pub(crate) fn is_lost(error: &str) -> bool {
    [
        PEER_NOT_CONNECTED,
        PEER_DISCONNECTED,
        PEER_TURNED_OFF,
        PEER_REMOVED,
    ]
    .contains(&error)
}
const PING_INTERVAL: Duration = Duration::from_secs(20);
/// A host answers every ping, so a link this quiet is dead even though no
/// FIN or RST came to say so (the host asleep, its network gone). Long enough
/// for a host busy with a slow request to answer late.
const SILENCE_LIMIT: Duration = Duration::from_secs(60);
const BACKOFF_MIN: Duration = Duration::from_secs(1);
const BACKOFF_MAX: Duration = Duration::from_secs(30);
/// How long a connect attempt waits for the forward before calling it a failure.
/// Longer than a TCP dial because it includes ssh authenticating to the host.
const TUNNEL_WAIT: Duration = Duration::from_secs(20);
const OUT_QUEUE: usize = 1024;
/// Floor between two loss-triggered replay requests for the same terminal. Bytes
/// go missing because the host drops output frames for a client whose queue is
/// backing up, and a replay is more bytes down that same queue — so a stream that
/// keeps losing must not keep asking.
const RESYNC_MIN_INTERVAL: Duration = Duration::from_secs(2);
/// Prefix for a replay that rebuilds a pane from scratch: leave the alt buffer,
/// DECOM off, DECAWM on, G0 back to ASCII, drop the scroll region, reset SGR, then
/// clear screen + scrollback and home.
///
/// Deliberately NOT a soft reset (`ESC [ ! p`): xterm.js implements DECSTR by
/// resetting the DEC private modes to their defaults, which clears the modes the
/// remote program turned on at startup and will never advertise again — bracketed
/// paste above all, which this app reads off the emulator on its own send path.
/// Those are input-side modes; a replay only has to rebuild the screen.
const SCREEN_RESET: &str = "\x1b[?1049l\x1b[?6l\x1b[?7h\x1b(B\x1b[r\x1b[0m\x1b[2J\x1b[3J\x1b[H";

fn sync_unsupported() -> String {
    format!("the other {MACHINE} needs to update lpm to sync config")
}

fn git_bring_unsupported() -> String {
    format!("the other {MACHINE} needs to update lpm to send its changes")
}

// --- shared state -------------------------------------------------------------

/// One outstanding `peer_invoke`, resolved when its `result` frame arrives (or the
/// connection drops / the wait times out).
struct Pending {
    done: Mutex<Option<Result<Value, String>>>,
    cv: Condvar,
}

/// The features a host advertised, each under its key in the peers row.
const PEER_FEATURES: [(&str, fn(&PeerConn) -> &AtomicBool); 25] = [
    ("supportsSync", |c| &c.supports_sync),
    ("supportsSync2", |c| &c.supports_sync2),
    ("supportsGitBring", |c| &c.supports_git_bring),
    ("supportsIgnoredSync", |c| &c.supports_ignored_sync),
    ("supportsGitFollow", |c| &c.supports_git_follow),
    ("supportsFileUpload", |c| &c.supports_file_upload),
    ("supportsFilePut", |c| &c.supports_file_put),
    ("supportsMediaRange", |c| &c.supports_media_range),
    ("supportsMediaAudio", |c| &c.supports_media_audio),
    ("supportsSelfUpdate", |c| &c.supports_self_update),
    ("supportsUpdateReview", |c| &c.supports_update_review),
    ("supportsHostSettings", |c| &c.supports_host_settings),
    ("supportsHostFolders", |c| &c.supports_host_folders),
    ("supportsHostFolderFolds", |c| &c.supports_host_folder_folds),
    ("supportsHostJobs", |c| &c.supports_host_jobs),
    ("supportsJobSkills", |c| &c.supports_job_skills),
    ("supportsPortTunnel", |c| &c.supports_port_tunnel),
    ("supportsHandoff", |c| &c.supports_handoff),
    ("supportsHandoffMemory", |c| &c.supports_handoff_memory),
    ("supportsTabShare", |c| &c.supports_tab_share),
    ("supportsAgentFiles", |c| &c.supports_agent_files),
    ("supportsAgentExec", |c| &c.supports_agent_exec),
    ("supportsWorktreeFrom", |c| &c.supports_worktree_from),
    ("supportsVideoSetup", |c| &c.supports_video_setup),
    ("keepsTerminals", |c| &c.keeps_terminals),
];

/// Live state for a single paired peer's connection.
struct PeerConn {
    slug: String,
    out: Mutex<Option<SyncSender<String>>>,
    connected: AtomicBool,
    last_error: Mutex<String>,
    attached: Mutex<HashSet<String>>, // raw host terminal ids the frontend has open
    ended: Mutex<HashSet<String>>,    // ...and those the host has since said are over
    // Per-terminal stream offset this Mac has already applied. Sent back as `sub`'s
    // `from` so a reconnect resumes with only the missed bytes instead of replaying
    // a mid-escape-sequence slice of the ring onto a half-reset emulator.
    offsets: Mutex<HashMap<String, u64>>,
    // When each terminal last asked the host to replay after detected byte loss.
    last_resync: Mutex<HashMap<String, Instant>>,
    // The size the host reports a shared tab at, which its guest renders at.
    sizes: Mutex<HashMap<String, (u16, u16)>>,
    guest: AtomicBool, // this is a tab someone shared with us, not a paired machine
    pending: Mutex<HashMap<u64, Arc<Pending>>>,
    enabled: AtomicBool,
    supports_sync: AtomicBool, // host advertised the configSync feature in `ready`
    supports_sync2: AtomicBool, // host also advertised configSync2 (revision-aware)
    supports_git_bring: AtomicBool, // host can hand over its working state as a packfile
    supports_git_follow: AtomicBool, // host can also answer the working-state fingerprint
    supports_ignored_sync: AtomicBool, // host lists, sends and takes files of its projects (ignoredhost.rs)
    supports_git_watch: AtomicBool,    // ...and push changes instead of waiting to be asked
    supports_remote_pair: AtomicBool,  // host can arm its own phone pairing and hand back the QR
    supports_file_upload: AtomicBool,  // host can take an attached file in chunks, not one frame
    supports_file_save: AtomicBool,    // ...and save one over a file of its own (hostfilesave.rs)
    supports_file_put: AtomicBool,     // ...and put one into a project's folder (fileput.rs)
    supports_media_range: AtomicBool,  // host serves a video's byte ranges for preview
    supports_media_audio: AtomicBool,  // ...and an audio file's
    supports_file_range: AtomicBool,   // host serves any file a chunk at a time
    supports_self_update: AtomicBool,  // a paired Mac can update lpm there (peermacupdate.rs)
    supports_update_review: AtomicBool, // ...and says first what that would stop
    update_wait: Mutex<Value>, // the update waiting there for work to end, or null
    beta_updates: AtomicBool, // the host follows the Beta update channel (updatechannel.rs)
    supports_host_settings: AtomicBool, // host shares the settings Settings shows (peersettings.rs)
    supports_host_folders: AtomicBool, // host shares its sidebar folders (hostfolders.rs)
    supports_host_folder_folds: AtomicBool, // ...and which of them are folded
    supports_host_jobs: AtomicBool, // host takes its shared automations from here (hostjobs.rs)
    supports_job_skills: AtomicBool, // ...and fills skills into their prompts (jobs/skill.rs)
    supports_port_tunnel: AtomicBool, // host opens its web servers here (porttunnel.rs)
    supports_phone_relay: AtomicBool, // host runs phones this Mac relays to it (peerclient/phone.rs)
    supports_limits: AtomicBool,      // host trades Claude usage limits (agent_limits_share.rs)
    supports_tab_share: AtomicBool,   // this Mac may share the host's tabs (tabshare/machines.rs)
    supports_handoff: AtomicBool, // host takes a session from here and gives one back (handoffhost.rs)
    supports_handoff_memory: AtomicBool, // ...a Codex or OpenCode one too, as its session memory
    supports_agent_files: AtomicBool, // agents here may copy files there, as far as it allows (agentcp.rs)
    supports_agent_exec: AtomicBool,  // ...and run commands there, when it allows (agentexec.rs)
    supports_agent_code: AtomicBool,  // ...on the code they have here (agentcode.rs)
    supports_worktree_from: AtomicBool, // a new worktree there starts on a picked branch (worktree_start.rs)
    supports_video_setup: AtomicBool,   // it can be set up for videos from here (video_setup)
    shares_sync_switch: AtomicBool, // its config-sync switch and ours are one (peerclient/syncswitch.rs)
    supports_wake: AtomicBool, // it sends another machine's wake signal for us (peerclient/wake.rs)
    keeps_terminals: AtomicBool, // its terminals outlive a restart of lpm there (termkeep.rs)
    agent_policy: Mutex<crate::agentfiles::Policy>, // ...what it allows them, as it last said
    host_home: Mutex<String>,  // its home folder as it writes paths; empty when it didn't say
    // The phones this Mac is relaying to the host, by channel: where the frames
    // the host sends each one go.
    phones: Mutex<HashMap<u64, SyncSender<String>>>,
    in_run: AtomicBool, // a request just queued is one of a run (see invoke_in_run)
    generation: AtomicU64, // bump to retire the current connection thread
    health: crate::peerhealth::LinkHealth,
    // The address that answered last, dialled first next time.
    last_host: Mutex<Option<String>>,
    // Whether it answers at an address none of the known ones was.
    moved: moved::Moved,
    // Present only for a peer reached over SSH. Owned here so the forward is torn
    // down with the connection rather than outliving it as a stray ssh process.
    tunnel: Mutex<Option<crate::peertunnel::Tunnel>>,
}

pub(crate) struct PhoneMachine {
    pub entry: PeerEntry,
    pub connected: bool,
    pub supports_remote_pair: bool,
    pub supports_phone_relay: bool,
}

/// Where a chunk sits relative to the stream already applied, given the chunk's
/// END offset and its byte length. `Some` is the position to hold after applying
/// it; `None` means bytes were lost and no position can be resumed from.
fn advance_offset(held: u64, end: u64, len: usize) -> Option<u64> {
    let start = end.saturating_sub(len as u64);
    if start > held {
        // The host drops output frames when a client's queue backs up, so a chunk
        // that starts past what we hold is the far side of a hole. Resuming after
        // one would hand back a stream missing those bytes for good, and nothing
        // downstream would ever repair it.
        None
    } else {
        // Starting at or before what we hold is an overlap, not a gap: the host
        // subscribes an id before it reads the ring, so the same bytes can arrive
        // once in the seed and again live. Keep the furthest point applied.
        Some(held.max(end))
    }
}

impl PeerConn {
    fn new(slug: &str) -> Self {
        PeerConn {
            slug: slug.to_string(),
            out: Mutex::new(None),
            connected: AtomicBool::new(false),
            last_error: Mutex::new(String::new()),
            tunnel: Mutex::new(None),
            attached: Mutex::new(HashSet::new()),
            ended: Mutex::new(HashSet::new()),
            offsets: Mutex::new(HashMap::new()),
            last_resync: Mutex::new(HashMap::new()),
            sizes: Mutex::new(HashMap::new()),
            guest: AtomicBool::new(false),
            pending: Mutex::new(HashMap::new()),
            enabled: AtomicBool::new(true),
            supports_sync: AtomicBool::new(false),
            supports_sync2: AtomicBool::new(false),
            supports_git_bring: AtomicBool::new(false),
            supports_git_follow: AtomicBool::new(false),
            supports_ignored_sync: AtomicBool::new(false),
            supports_git_watch: AtomicBool::new(false),
            supports_remote_pair: AtomicBool::new(false),
            supports_file_upload: AtomicBool::new(false),
            supports_file_save: AtomicBool::new(false),
            supports_file_put: AtomicBool::new(false),
            supports_media_range: AtomicBool::new(false),
            supports_media_audio: AtomicBool::new(false),
            supports_file_range: AtomicBool::new(false),
            supports_self_update: AtomicBool::new(false),
            supports_update_review: AtomicBool::new(false),
            update_wait: Mutex::new(Value::Null),
            beta_updates: AtomicBool::new(false),
            supports_host_settings: AtomicBool::new(false),
            supports_host_folders: AtomicBool::new(false),
            supports_host_folder_folds: AtomicBool::new(false),
            supports_host_jobs: AtomicBool::new(false),
            supports_job_skills: AtomicBool::new(false),
            supports_port_tunnel: AtomicBool::new(false),
            supports_phone_relay: AtomicBool::new(false),
            supports_limits: AtomicBool::new(false),
            supports_tab_share: AtomicBool::new(false),
            supports_handoff: AtomicBool::new(false),
            supports_handoff_memory: AtomicBool::new(false),
            supports_agent_files: AtomicBool::new(false),
            supports_agent_exec: AtomicBool::new(false),
            supports_agent_code: AtomicBool::new(false),
            supports_worktree_from: AtomicBool::new(false),
            supports_video_setup: AtomicBool::new(false),
            shares_sync_switch: AtomicBool::new(false),
            supports_wake: AtomicBool::new(false),
            keeps_terminals: AtomicBool::new(false),
            agent_policy: Mutex::new(Default::default()),
            host_home: Mutex::new(String::new()),
            phones: Mutex::new(HashMap::new()),
            in_run: AtomicBool::new(false),
            health: Default::default(),
            generation: AtomicU64::new(0),
            last_host: Mutex::new(None),
            moved: Default::default(),
        }
    }

    fn send(&self, frame: String) -> Result<(), String> {
        match self.out.lock().unwrap().as_ref() {
            Some(tx) => tx
                .try_send(frame)
                .map_err(|_| "peer send queue full".to_string()),
            None => Err(PEER_NOT_CONNECTED.to_string()),
        }
    }

    /// Wake the connection's loop. False once it has no queue: the link
    /// dropped or was retired.
    fn wake(&self) -> bool {
        self.out
            .lock()
            .unwrap()
            .as_ref()
            .is_some_and(|tx| !matches!(tx.try_send(WAKE), Err(TrySendError::Disconnected(_))))
    }

    /// Queue a frame, waiting for room rather than dropping it: a tunnelled byte
    /// stream can't lose a chunk the way terminal output can be reseeded.
    fn send_waiting(&self, frame: String) -> Result<(), String> {
        let tx = self.out.lock().unwrap().clone();
        tx.ok_or_else(|| PEER_NOT_CONNECTED.to_string())?
            .send(frame)
            .map_err(|_| PEER_NOT_CONNECTED.to_string())
    }

    /// The `sub` frame for a terminal, carrying `from` only when this Mac still
    /// holds a screen for it. Omitting `from` asks the host for a full reseed,
    /// which is also what an older host does with a `from` it can't honour.
    ///
    /// `claim: false` because every tab subscribes, including ones in the
    /// background: control follows what a window shows, which `ctl` reports.
    fn sub_frame(&self, id: &str) -> String {
        match self.offsets.lock().unwrap().get(id) {
            Some(&from) => {
                json!({ "t": "sub", "id": id, "from": from, "claim": false }).to_string()
            }
            None => json!({ "t": "sub", "id": id, "claim": false }).to_string(),
        }
    }

    /// Subscribe a terminal's host stream and remember it for reconnects.
    ///
    /// `resume` is the caller's word that the emulator these bytes were being
    /// applied to is still on screen. Only the caller can know that: this state
    /// outlives the webview, so after a reload every pane is a blank emulator
    /// while the offsets still point deep into their streams — resuming there
    /// would deliver nothing but the bytes since, onto nothing.
    fn subscribe(&self, id: &str, resume: bool) {
        {
            let mut ended = self.ended.lock().unwrap();
            if resume && ended.contains(id) {
                // That screen already showed the stream end, and the host can only
                // say so again: every remount would print the ending once more.
                return;
            }
            ended.remove(id);
        }
        let already = !self.attached.lock().unwrap().insert(id.to_string());
        if !resume {
            // A blank emulator needs the screen rebuilt whatever the stream is
            // doing, so this always asks — the host answers a `from`-less sub with
            // a reset seed, which overwrites whatever the live stream delivers.
            self.forget_offset(id);
        } else if already && self.connected.load(Ordering::Relaxed) {
            // This id is already subscribed on a live connection, so the host never
            // stopped sending it. Asking again would replay everything since the
            // offset we hold — bytes the emulator took live — straight onto it a
            // second time. Only a subscription that actually stopped needs resuming,
            // and that is either a fresh PeerConn (`attached` empty) or the
            // reconnect path, which re-subscribes from `attached` itself.
            return;
        }
        let _ = self.send(self.sub_frame(id));
    }

    /// Anchor a terminal's stream at the end of a full replay: the screen is being
    /// rebuilt from here, so no earlier position applies. `None` means the host
    /// reported no offset — it predates the resume contract, so forget any offset
    /// for that id and let the next `sub` ask for a full reseed.
    fn anchor_offset(&self, id: &str, off: Option<u64>) {
        let mut map = self.offsets.lock().unwrap();
        match off {
            Some(off) => {
                map.insert(id.to_string(), off);
            }
            None => {
                map.remove(id);
            }
        }
    }

    /// Advance a terminal's stream by a chunk that continues the screen already on
    /// it. Only an id a replay has anchored can advance: once bytes are missing,
    /// every position after them describes a screen with a hole in it and must
    /// never become something to resume from.
    fn extend_offset(&self, id: &str, off: Option<u64>, len: usize) {
        let lost = {
            let mut map = self.offsets.lock().unwrap();
            let (next, lost) = match (off, map.get(id).copied()) {
                (Some(end), Some(held)) => {
                    let next = advance_offset(held, end, len);
                    (next, next.is_none())
                }
                // No offset held is not loss, and a host that reports no offset at
                // all predates the contract — neither has a replay to ask for.
                _ => (None, false),
            };
            match next {
                Some(next) => {
                    map.insert(id.to_string(), next);
                }
                None => {
                    map.remove(id);
                }
            }
            lost
        };
        if lost {
            self.request_resync(id);
        }
    }

    /// Ask the host to rebuild a terminal's screen from scratch after bytes went
    /// missing. The gapped chunk is emitted to the emulator regardless — dropping
    /// it would only widen the hole — so without this the pane keeps a screen with
    /// a hole in it for as long as the connection stays up.
    ///
    /// Two guards keep a losing stream from resubscribing in a loop: the offset was
    /// just dropped, so no further loss is detectable until a reset seed anchors the
    /// stream again, and a request inside `RESYNC_MIN_INTERVAL` of the last one is
    /// skipped in case that seed is itself followed by loss.
    fn request_resync(&self, id: &str) {
        {
            let now = Instant::now();
            let mut last = self.last_resync.lock().unwrap();
            if last
                .get(id)
                .is_some_and(|prev| now.duration_since(*prev) < RESYNC_MIN_INTERVAL)
            {
                return;
            }
            last.insert(id.to_string(), now);
        }
        // Deliberately not `sub_frame`: this must carry no `from` at all, whatever
        // another thread may have anchored in the meantime.
        let _ = self.send(json!({ "t": "sub", "id": id, "claim": false }).to_string());
    }

    fn forget_offset(&self, id: &str) {
        self.offsets.lock().unwrap().remove(id);
        // The stream this paced any repair of is over: a later attach on the same id
        // is a new screen and must be able to repair itself immediately.
        self.last_resync.lock().unwrap().remove(id);
    }

    /// The host says a terminal ended. Stop re-subscribing it on every reconnect,
    /// where a restarted host would answer each time with an empty screen, and
    /// forget its offset so nothing ever resumes from a dead stream.
    fn end_stream(&self, id: &str) {
        self.attached.lock().unwrap().remove(id);
        self.ended.lock().unwrap().insert(id.to_string());
        self.forget_offset(id);
    }

    /// Fail every outstanding invoke — called when the connection drops so no
    /// caller hangs to its own timeout.
    fn fail_pending(&self, reason: &str) {
        let mut map = self.pending.lock().unwrap();
        for (_, p) in map.drain() {
            *p.done.lock().unwrap() = Some(Err(reason.to_string()));
            p.cv.notify_all();
        }
    }
}

struct ClientInner {
    config: SharedConfig,
    app: Mutex<Option<AppHandle>>,
    conns: Mutex<HashMap<String, Arc<PeerConn>>>,
    next_req: AtomicU64,
    pair_gen: AtomicU64, // bumped to cancel an in-flight tap-to-approve request
    wakes: Mutex<HashMap<String, wake::Wake>>, // the machines being woken from here
}

#[derive(Clone)]
pub struct PeerClientHub {
    inner: Arc<ClientInner>,
}

impl Default for PeerClientHub {
    fn default() -> Self {
        Self::new(Arc::new(Mutex::new(peer::PeerConfig::default())))
    }
}

impl PeerClientHub {
    pub fn new(config: SharedConfig) -> Self {
        PeerClientHub {
            inner: Arc::new(ClientInner {
                config,
                app: Mutex::new(None),
                conns: Mutex::new(HashMap::new()),
                next_req: AtomicU64::new(0),
                pair_gen: AtomicU64::new(0),
                wakes: Mutex::new(HashMap::new()),
            }),
        }
    }

    fn app(&self) -> Option<AppHandle> {
        self.inner.app.lock().unwrap().clone()
    }

    /// Reached only over TLS: an unpinned peer may still be on the old
    /// plaintext link, which a password or code never goes over.
    pub(crate) fn is_pinned(&self, slug: &str) -> bool {
        self.peer_entry(slug).is_some_and(|p| p.tls_fp.is_some())
    }

    pub(crate) fn peer_entry(&self, slug: &str) -> Option<PeerEntry> {
        self.inner
            .config
            .lock()
            .unwrap()
            .peers
            .iter()
            .find(|p| p.slug == slug)
            .cloned()
    }

    /// Connection status rows for the Another computer and Server screens, one
    /// per persisted peer.
    pub fn peers_state(&self) -> Value {
        let peers = self.inner.config.lock().unwrap().peers.clone();
        let conns = self.inner.conns.lock().unwrap();
        let rows: Vec<Value> = peers
            .iter()
            .map(|p| {
                let conn = conns.get(&p.slug);
                let connected = conn
                    .map(|c| c.connected.load(Ordering::Relaxed))
                    .unwrap_or(false);
                let beta_updates = conn
                    .map(|c| c.beta_updates.load(Ordering::Relaxed))
                    .unwrap_or(false);
                let agent_policy = conn
                    .map(|c| *c.agent_policy.lock().unwrap())
                    .unwrap_or_default();
                let last_error = conn
                    .map(|c| c.last_error.lock().unwrap().clone())
                    .unwrap_or_default();
                // Reported apart from `connected` on purpose: a dead forward and a
                // dead host both leave a peer disconnected, and they have nothing
                // in common to do about them.
                let tunnel = conn
                    .and_then(|c| {
                        c.tunnel
                            .lock()
                            .unwrap()
                            .as_ref()
                            .map(|t| t.state().as_str())
                    })
                    .unwrap_or("");
                // The live session came in at a tailnet address: the row says so,
                // since that is the route that keeps working away from home.
                let over_tailscale = connected
                    && !p.ssh.is_set()
                    && conn
                        .and_then(|c| c.last_host.lock().unwrap().clone())
                        .is_some_and(|h| crate::tailnet_dial::is_tailnet_host(&h));
                let (updating, update_error) = crate::hostautoupdate::row_state(&p.slug, connected);
                let wake = self.wake_state(&p.slug);
                let mut row = json!({
                    "slug": p.slug,
                    "alias": p.alias,
                    "hostId": p.host_id,
                    "host": p.host,
                    "port": p.port,
                    "enabled": p.enabled,
                    "connected": connected,
                    "link": conn.filter(|_| connected).map(|c| c.health.json()),
                    "overTailscale": over_tailscale,
                    "foundAt": conn.filter(|_| connected).and_then(|c| c.moved.found_at()),
                    "agentFiles": agent_policy.access,
                    "agentScope": agent_policy.scope,
                    "agentRun": agent_policy.run,
                    "updateWait": conn.map(|c| c.update_wait.lock().unwrap().clone()),
                    "updateChannel": if beta_updates { "beta" } else { "stable" },
                    // Whether the peer's identity is pinned (verified-encrypted). An
                    // auto run refuses an unpinned channel, so the UI hints on it.
                    "pinned": p.tls_fp.is_some(),
                    "lastSyncAt": p.last_sync_at,
                    "lastError": last_error,
                    "autoSync": p.auto_sync,
                    "autoSyncOffer": syncswitch::offered(p),
                    "platform": p.platform,
                    "headless": p.headless,
                    "timeZone": p.time_zone,
                    "sshHost": p.ssh.destination(),
                    "sshTarget": address::typed_target(&p.ssh),
                    "sshIdentity": conn.filter(|_| !connected).and_then(|c| {
                        c.tunnel.lock().unwrap().as_ref()?.refused_identity()
                    }),
                    "version": p.version,
                    "tunnel": tunnel,
                    "updating": updating,
                    "updateError": update_error,
                    "canWake": wake::can_wake(p),
                    "waking": wake == Some(wake::Wake::Trying),
                    "wakeFailed": wake == Some(wake::Wake::Failed),
                });
                for (key, flag) in PEER_FEATURES {
                    row[key] = conn.is_some_and(|c| flag(c).load(Ordering::Relaxed)).into();
                }
                row
            })
            .collect();
        Value::Array(rows)
    }

    /// Record that this peer is reached by forwarding over SSH, and restart its
    /// connection so it comes back up through its own tunnel. `remote_port` is the
    /// port on the HOST — with a forward in play, the entry's port is what the far
    /// side listens on, not anything dialable from here.
    pub(crate) fn set_peer_ssh(
        &self,
        slug: &str,
        target: &crate::peertunnel::SshTarget,
        remote_port: u16,
    ) -> Result<(), String> {
        {
            let mut cfg = self.inner.config.lock().unwrap();
            let entry = cfg
                .peers
                .iter_mut()
                .find(|p| p.slug == slug)
                .ok_or_else(|| "that peer is no longer configured".to_string())?;
            entry.ssh = target.clone();
            entry.host = target.host.trim().to_string();
            entry.port = remote_port;
            let snapshot = cfg.clone();
            drop(cfg);
            peer::save_config(&snapshot)?;
        }
        self.start_conn(slug);
        emit_state_changed(self);
        Ok(())
    }

    /// (Re)start the connection thread for a peer, retiring any current one.
    pub(crate) fn start_conn(&self, slug: &str) {
        let mut conns = self.inner.conns.lock().unwrap();
        let conn = conns
            .entry(slug.to_string())
            .or_insert_with(|| Arc::new(PeerConn::new(slug)))
            .clone();
        conn.enabled.store(true, Ordering::SeqCst);
        let generation = conn.generation.fetch_add(1, Ordering::SeqCst) + 1;
        // A retired loop asleep on an idle link has to leave before the new
        // session takes `out`, or its cleanup would drop that session too.
        conn.wake();
        drop(conns);
        let hub = self.clone();
        let conn2 = conn.clone();
        std::thread::spawn(move || run_conn(hub, conn2, generation));
    }

    /// Dial `slug` again now, as `peer_reconnect` does. Nothing while it's paused.
    pub(crate) fn reconnect(&self, slug: &str) -> Result<(), String> {
        let entry = self.peer_entry(slug).ok_or("no such peer")?;
        if entry.enabled {
            self.stop_conn(slug, "reconnecting");
            self.start_conn(slug);
            emit_state_changed(self);
        }
        Ok(())
    }

    /// Stop and forget a peer's live connection (config is handled by the caller).
    /// `reason` is what any in-flight request to that peer fails with, so a caller
    /// that is only restarting the connection doesn't report it as a removal.
    fn stop_conn(&self, slug: &str, reason: &str) {
        if let Some(conn) = self.inner.conns.lock().unwrap().remove(slug) {
            if let Some(tunnel) = conn.tunnel.lock().unwrap().take() {
                tunnel.stop();
            }
            conn.enabled.store(false, Ordering::SeqCst);
            conn.generation.fetch_add(1, Ordering::SeqCst);
            *conn.out.lock().unwrap() = None;
            conn.connected.store(false, Ordering::Relaxed);
            // This connection is retired, not merely dropped: its streams end here,
            // so nothing may later resume from an offset into them.
            conn.attached.lock().unwrap().clear();
            conn.offsets.lock().unwrap().clear();
            conn.phones.lock().unwrap().clear();
            crate::porttunnel::drop_client_conn(slug);
            conn.fail_pending(reason);
        }
    }

    /// Queue `frame` for the machine `slug` while connected; whether it was.
    fn send_to(&self, slug: &str, frame: String) -> bool {
        let conn = self.inner.conns.lock().unwrap().get(slug).cloned();
        conn.is_some_and(|c| c.connected.load(Ordering::Relaxed) && c.send(frame).is_ok())
    }

    /// This Mac's device id on the machine about to be paired, when it is one
    /// already paired here — the same certificate, or the same address — so the
    /// machine replaces that record instead of adding a second one.
    fn known_device(&self, hosts: &[String], port: u16, fp: Option<&str>) -> Option<String> {
        let cfg = self.inner.config.lock().unwrap();
        cfg.peers
            .iter()
            .find(|p| {
                fp.is_some_and(|f| p.tls_fp.as_deref() == Some(f))
                    || (p.port == port && hosts.iter().any(|h| *h == p.host))
            })
            .map(|p| p.device_id.clone())
    }

    /// The name this Mac already gave the machine `host_id`, or the one behind the
    /// certificate `fp`, kept over the one it reports when it is paired again.
    fn kept_alias(&self, host_id: &str, fp: Option<&str>) -> Option<String> {
        let cfg = self.inner.config.lock().unwrap();
        cfg.peers
            .iter()
            .find(|p| same_machine(p, host_id, fp) && !p.alias.trim().is_empty())
            .map(|p| p.alias.clone())
    }

    /// After pairing, the entry `slug` is the one for its machine: any other
    /// for the same machine (paired before, under another slug) goes, so the
    /// machine and its projects aren't listed twice. What was chosen about its
    /// config sync stays, and the copies that follow it keep following.
    fn keep_newest(&self, slug: &str) -> Result<(), String> {
        let replaced: Vec<String> = {
            let mut cfg = self.inner.config.lock().unwrap();
            let drop_at = superseded(&cfg.peers, slug);
            let replaced = drop_at
                .iter()
                .map(|&i| cfg.peers[i].slug.clone())
                .filter(|s| s != slug)
                .collect();
            let before = drop_at.last().map(|&i| cfg.peers[i].clone());
            if let (Some(before), Some(now)) =
                (before, cfg.peers.iter_mut().rfind(|p| p.slug == slug))
            {
                syncswitch::carry_over(now, &before);
            }
            let mut i = 0;
            cfg.peers.retain(|_| {
                i += 1;
                !drop_at.contains(&(i - 1))
            });
            let snapshot = cfg.clone();
            drop(cfg);
            peer::save_config(&snapshot)?;
            replaced
        };
        for old in &replaced {
            crate::gitfollowstore::carry_over(old, slug);
        }
        if !replaced.is_empty() {
            if let Some(app) = self.app() {
                crate::gitfollow::follows_changed(&app);
            }
        }
        // A machine that predates `replaces` kept the old record: have it drop it.
        let told: Vec<bool> = replaced
            .iter()
            .map(|old| self.send_to(old, json!({ "t": "forget" }).to_string()))
            .collect();
        if told.contains(&true) {
            std::thread::sleep(LAST_FRAME_GRACE);
        }
        for old in replaced {
            self.stop_conn(&old, "replaced by a new pairing");
        }
        Ok(())
    }

    /// Drive a tap-to-approve pairing request against a discovered Mac: dial the
    /// first reachable candidate, send `pairRequest`, surface the SAS via
    /// `peer-pair-pending`, and wait (staying cancellable) for the host's `paired`.
    /// On success persist the peer and open its connection; if the reply asks for
    /// reciprocal pairing, enable our own hosting and hand it an invite so it can
    /// dial back (peerclient/bothways.rs). Runs blocking, off the UI thread.
    fn pair_request_blocking(&self, hosts: Vec<String>, port: u16) -> Result<Value, String> {
        let port = if port == 0 { 8766 } else { port };
        // A fresh request supersedes any prior in-flight one (and is itself
        // cancelled when peer_pair_cancel bumps the counter again).
        let generation = self.inner.pair_gen.fetch_add(1, Ordering::SeqCst) + 1;

        let mut chosen: Option<(ClientWs, String, Option<String>)> = None;
        let mut last_err = "no candidate addresses".to_string();
        let cancelled = || self.inner.pair_gen.load(Ordering::SeqCst) != generation;
        for h in &hosts {
            let dialed = dial_reciprocal(h, port, Some(CONNECT_TIMEOUT));
            // Before it is asked: a request nobody waits for would still put the
            // question on that machine's screen.
            if cancelled() {
                return Err(PAIRING_CANCELLED.to_string());
            }
            match dialed {
                Ok((ws, fp)) => {
                    chosen = Some((ws, h.clone(), fp));
                    break;
                }
                Err(e) => last_err = e,
            }
        }
        let (mut ws, host, captured_fp) = match chosen {
            Some(v) => v,
            None => return Err(format!("could not reach that machine: {last_err}")),
        };

        let known = self.known_device(&[host.clone()], port, captured_fp.as_deref());
        ws.send(Message::text(
            json!({ "t": "pairRequest", "name": local_name(), "hostId": peer::local_host_id(),
                "platform": peer::platform_id(), "replaces": known })
            .to_string(),
        ))
        .map_err(|e| e.to_string())?;
        let _ = ws.get_ref().tcp().set_read_timeout(Some(POLL));

        let deadline = Instant::now() + PAIR_REQUEST_WINDOW;
        loop {
            if cancelled() {
                let _ = ws.close(None);
                let _ = ws.flush();
                return Err(PAIRING_CANCELLED.to_string());
            }
            if Instant::now() >= deadline {
                return Err("pairing request timed out".to_string());
            }
            match ws.read() {
                Ok(m) if m.is_close() => return Err(PAIRING_HUNG_UP.to_string()),
                Ok(m) if m.is_text() => {
                    let Ok(txt) = m.to_text() else { continue };
                    let Ok(v) = serde_json::from_str::<Value>(txt) else {
                        continue;
                    };
                    match v.get("t").and_then(Value::as_str).unwrap_or_default() {
                        "pairPending" => {
                            let sas = v.get("sas").and_then(Value::as_str).unwrap_or_default();
                            if let Some(app) = self.app() {
                                let _ = app
                                    .emit("peer-pair-pending", json!({ "sas": sas, "host": host }));
                            }
                        }
                        "paired" => {
                            return self.finish_pair_request(
                                &mut ws,
                                &v,
                                &host,
                                &hosts,
                                port,
                                captured_fp,
                            );
                        }
                        "error" => {
                            return Err(v
                                .get("error")
                                .and_then(Value::as_str)
                                .unwrap_or("pairing rejected")
                                .to_string());
                        }
                        _ => {}
                    }
                }
                Ok(_) => {}
                Err(WsError::Io(ref e))
                    if e.kind() == std::io::ErrorKind::WouldBlock
                        || e.kind() == std::io::ErrorKind::TimedOut => {}
                Err(WsError::ConnectionClosed) | Err(WsError::AlreadyClosed) => {
                    return Err(PAIRING_HUNG_UP.to_string());
                }
                Err(e) => return Err(e.to_string()),
            }
        }
    }

    /// Persist the paired host from a `paired` reply, start its connection, and — if
    /// the host asked for reciprocal pairing — enable our own hosting and send back
    /// a `reciprocalInvite` so the host can dial us. Returns the new slug.
    fn finish_pair_request(
        &self,
        ws: &mut ClientWs,
        reply: &Value,
        host: &str,
        hosts: &[String],
        port: u16,
        captured_fp: Option<String>,
    ) -> Result<Value, String> {
        let s = |k: &str| {
            reply
                .get(k)
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string()
        };
        let device_id = s("deviceId");
        let token = s("token");
        let slug = s("slug");
        let host_id = s("hostId");
        let host_name = {
            let n = s("hostName");
            if let Some(kept) = self.kept_alias(&host_id, captured_fp.as_deref()) {
                kept
            } else if n.is_empty() {
                "Mac".to_string()
            } else {
                n
            }
        };
        if device_id.is_empty() || token.is_empty() || slug.len() != 8 {
            return Err(format!(
                "the other {MACHINE} sent an incomplete pairing reply"
            ));
        }
        {
            let mut cfg = self.inner.config.lock().unwrap();
            cfg.peers.push(PeerEntry {
                slug: slug.clone(),
                alias: host_name,
                host: host.to_string(),
                addrs: usable_addrs(hosts.iter().cloned(), host),
                port,
                device_id,
                token,
                host_id,
                // Pin the leaf captured during the encrypted pairing handshake (Some
                // over wss). None only when we fell back to plaintext against an old
                // host — then the first authed session pins it (pin-after-auth).
                tls_fp: captured_fp,
                enabled: true,
                last_sync_at: 0,
                auto_sync: false,
                auto_sync_at: 0,
                platform: s("hostPlatform"),
                headless: reply.get("hostHeadless").and_then(Value::as_bool),
                time_zone: None,
                version: s("hostVersion"),
                phone_server_id: String::new(),
                ssh: Default::default(),
                wake: Vec::new(),
            });
        }
        self.keep_newest(&slug)?;
        self.start_conn(&slug);
        emit_state_changed(self);

        if bothways::waits_for_invite(reply) {
            bothways::offer(self, ws);
        }
        let _ = ws.close(None);
        let _ = ws.flush();
        Ok(json!({ "slug": slug }))
    }

    pub(crate) fn invoke_blocking(
        &self,
        slug: &str,
        cmd: &str,
        args: Value,
    ) -> Result<Value, String> {
        self.invoke_within(
            slug,
            cmd,
            args,
            crate::peer::dispatch_timeout(cmd) + INVOKE_GRACE,
        )
    }

    pub(crate) fn invoke_within(
        &self,
        slug: &str,
        cmd: &str,
        args: Value,
        timeout: Duration,
    ) -> Result<Value, String> {
        self.request_blocking(
            slug,
            timeout,
            |req| json!({ "t": "invoke", "reqId": req, "cmd": cmd, "args": args }),
        )
    }

    /// `invoke_blocking` for one request of a run (a video's blocks, a file's
    /// chunks): the connection sends the next one out without waiting on its
    /// poll. Terminal acks and the UI's polls don't, so a busy terminal never
    /// keeps an idle connection waking fast.
    pub(crate) fn invoke_in_run(
        &self,
        slug: &str,
        cmd: &str,
        args: Value,
    ) -> Result<Value, String> {
        if let Some(conn) = self.inner.conns.lock().unwrap().get(slug) {
            conn.in_run.store(true, Ordering::Relaxed);
        }
        self.invoke_blocking(slug, cmd, args)
    }

    /// Send one correlated request frame and block on its `result` reply (or a
    /// disconnect / timeout). The frame builder receives the allocated reqId so
    /// callers can shape any frame type — invoke, syncDigest, syncFetch, syncApply
    /// — over the same pending-map machinery.
    pub(crate) fn request_blocking(
        &self,
        slug: &str,
        timeout: Duration,
        make_frame: impl FnOnce(u64) -> Value,
    ) -> Result<Value, String> {
        let conn = self
            .inner
            .conns
            .lock()
            .unwrap()
            .get(slug)
            .cloned()
            .ok_or_else(|| PEER_UNKNOWN.to_string())?;
        if !conn.connected.load(Ordering::Relaxed) {
            return Err(PEER_NOT_CONNECTED.to_string());
        }
        let req = self.inner.next_req.fetch_add(1, Ordering::SeqCst) + 1;
        let pending = Arc::new(Pending {
            done: Mutex::new(None),
            cv: Condvar::new(),
        });
        conn.pending.lock().unwrap().insert(req, pending.clone());
        let frame = make_frame(req).to_string();
        if let Err(e) = conn.send(frame) {
            conn.pending.lock().unwrap().remove(&req);
            return Err(e);
        }

        let deadline = Instant::now() + timeout;
        let mut guard = pending.done.lock().unwrap();
        while guard.is_none() {
            let Some(remaining) = deadline.checked_duration_since(Instant::now()) else {
                break;
            };
            let (g, to) = pending.cv.wait_timeout(guard, remaining).unwrap();
            guard = g;
            if to.timed_out() {
                break;
            }
        }
        let result = guard.take();
        drop(guard);
        conn.pending.lock().unwrap().remove(&req);
        result.unwrap_or_else(|| Err(PEER_REQUEST_TIMED_OUT.to_string()))
    }

    /// Whether the machine shares its own sidebar layout (hostfolders.rs), which
    /// then is the order its projects show in here.
    pub(crate) fn shares_layout(&self, slug: &str) -> bool {
        let conns = self.inner.conns.lock().unwrap();
        conns
            .get(slug)
            .is_some_and(|c| c.supports_host_folders.load(Ordering::Relaxed))
    }

    /// Every enabled peer with whether it is up and can arm a phone pairing, for
    /// handing this Mac's machines to a phone (remote_machines.rs).
    pub(crate) fn phone_machines(&self) -> Vec<PhoneMachine> {
        let peers = self.inner.config.lock().unwrap().peers.clone();
        let conns = self.inner.conns.lock().unwrap();
        peers
            .into_iter()
            .filter(|p| p.enabled)
            .map(|entry| {
                let conn = conns.get(&entry.slug);
                let flag = |f: fn(&PeerConn) -> &AtomicBool| {
                    conn.is_some_and(|c| f(c).load(Ordering::Relaxed))
                };
                PhoneMachine {
                    connected: flag(|c| &c.connected),
                    supports_remote_pair: flag(|c| &c.supports_remote_pair),
                    supports_phone_relay: flag(|c| &c.supports_phone_relay),
                    entry,
                }
            })
            .collect()
    }

    /// Ask a host to arm its own phone pairing and hand back the QR payload. The
    /// host computes it — its addresses and certificate are the ones the phone
    /// has to reach and pin, and neither is knowable from here.
    pub(crate) fn remote_pair_blocking(&self, slug: &str) -> Result<Value, String> {
        let conn = self
            .inner
            .conns
            .lock()
            .unwrap()
            .get(slug)
            .cloned()
            .ok_or_else(|| PEER_UNKNOWN.to_string())?;
        if !conn.connected.load(Ordering::Relaxed) {
            return Err(PEER_NOT_CONNECTED.to_string());
        }
        if !conn.supports_remote_pair.load(Ordering::Relaxed) {
            return Err(REMOTE_PAIR_UNSUPPORTED.to_string());
        }
        self.request_blocking(
            slug,
            REMOTE_PAIR_TIMEOUT,
            |req| json!({ "t": "remotePair", "reqId": req }),
        )
        .map(pairqr::with_own_qr)
    }

    /// Whether this peer takes an attached file in chunks. Not a guard: a host that
    /// doesn't is sent the file as one frame instead, up to what that frame holds.
    pub(crate) fn supports_file_upload(&self, slug: &str) -> bool {
        self.inner
            .conns
            .lock()
            .unwrap()
            .get(slug)
            .is_some_and(|c| c.supports_file_upload.load(Ordering::Relaxed))
    }

    /// Whether this peer takes a save of any file of its own, in chunks
    /// (peercopysync.rs). One that doesn't takes a single write of text.
    pub(crate) fn supports_file_save(&self, slug: &str) -> bool {
        self.inner
            .conns
            .lock()
            .unwrap()
            .get(slug)
            .is_some_and(|c| c.supports_file_save.load(Ordering::Relaxed))
    }

    /// Whether this peer puts a file into a project's folder (peerfileput.rs).
    pub(crate) fn supports_file_put(&self, slug: &str) -> bool {
        self.inner
            .conns
            .lock()
            .unwrap()
            .get(slug)
            .is_some_and(|c| c.supports_file_put.load(Ordering::Relaxed))
    }

    /// Whether lpm on this peer can be updated from here.
    pub(crate) fn supports_self_update(&self, slug: &str) -> bool {
        self.inner
            .conns
            .lock()
            .unwrap()
            .get(slug)
            .is_some_and(|c| c.supports_self_update.load(Ordering::Relaxed))
    }

    /// Whether this peer shares its own settings with this Mac.
    pub(crate) fn supports_host_settings(&self, slug: &str) -> bool {
        self.inner
            .conns
            .lock()
            .unwrap()
            .get(slug)
            .is_some_and(|c| c.supports_host_settings.load(Ordering::Relaxed))
    }

    /// Record the update channel the host follows, as its settings now say.
    /// Announced at once, so its update line stops comparing against the old one.
    pub(crate) fn note_update_channel(&self, slug: &str, beta: bool) {
        let changed = self
            .inner
            .conns
            .lock()
            .unwrap()
            .get(slug)
            .is_some_and(|c| c.beta_updates.swap(beta, Ordering::Relaxed) != beta);
        if changed {
            emit_state_changed(self);
        }
    }

    /// Whether this peer's host opens its web servers here (porttunnel.rs).
    pub(crate) fn supports_port_tunnel(&self, slug: &str) -> bool {
        self.inner
            .conns
            .lock()
            .unwrap()
            .get(slug)
            .is_some_and(|c| c.supports_port_tunnel.load(Ordering::Relaxed))
    }

    /// Queue `frame` for the connected machine `slug`, waiting for room.
    pub(crate) fn send_waiting(&self, slug: &str, frame: String) -> Result<(), String> {
        let conn = self.inner.conns.lock().unwrap().get(slug).cloned();
        conn.ok_or_else(|| PEER_NOT_CONNECTED.to_string())?
            .send_waiting(frame)
    }

    /// Whether this peer's host serves a video's byte ranges for preview.
    pub(crate) fn supports_media_range(&self, slug: &str) -> bool {
        self.inner
            .conns
            .lock()
            .unwrap()
            .get(slug)
            .is_some_and(|c| c.supports_media_range.load(Ordering::Relaxed))
    }

    /// Whether this peer's host serves any file a chunk at a time.
    pub(crate) fn supports_file_range(&self, slug: &str) -> bool {
        self.inner
            .conns
            .lock()
            .unwrap()
            .get(slug)
            .is_some_and(|c| c.supports_file_range.load(Ordering::Relaxed))
    }

    /// Guard: the peer must be connected and its host must speak "bring changes".
    pub(crate) fn require_git_bring(&self, slug: &str) -> Result<(), String> {
        self.require_feature(
            slug,
            |c| c.supports_git_bring.load(Ordering::Relaxed),
            &git_bring_unsupported(),
        )
    }

    /// Guard: the peer must be connected and take a session handed to it.
    pub(crate) fn require_handoff(&self, slug: &str) -> Result<(), String> {
        self.require_feature(
            slug,
            |c| c.supports_handoff.load(Ordering::Relaxed),
            &format!("the other {MACHINE} needs to update lpm to continue a session there"),
        )
    }

    /// Guard: the peer must also take a Codex or OpenCode session as its memory.
    pub(crate) fn require_handoff_memory(&self, slug: &str) -> Result<(), String> {
        self.require_feature(
            slug,
            |c| c.supports_handoff_memory.load(Ordering::Relaxed),
            &format!("the other {MACHINE} needs to update lpm to continue this agent there"),
        )
    }

    /// Guard: the peer must also answer the working-state fingerprint a followed
    /// project polls for.
    pub(crate) fn require_git_follow(&self, slug: &str) -> Result<(), String> {
        self.require_feature(
            slug,
            |c| c.supports_git_follow.load(Ordering::Relaxed),
            &git_bring_unsupported(),
        )
    }

    /// Guard: the peer must be connected and list, send and take the files of
    /// its projects (ignoredhost.rs).
    pub(crate) fn require_ignored_sync(&self, slug: &str) -> Result<(), String> {
        self.require_feature(
            slug,
            |c| c.supports_ignored_sync.load(Ordering::Relaxed),
            IGNORED_SYNC_UNSUPPORTED,
        )
    }

    /// The machines this one connects to, by hostId: slug, name, and whether it
    /// is enabled and connected now. One paired before hostIds were sent has
    /// none and is left out.
    pub(crate) fn paired_hosts(&self) -> Vec<(String, String, String, bool)> {
        let peers = self.inner.config.lock().unwrap().peers.clone();
        let conns = self.inner.conns.lock().unwrap();
        peers
            .into_iter()
            .filter(|p| !p.host_id.is_empty())
            .map(|p| {
                let up = p.enabled
                    && conns.get(&p.slug).is_some_and(|c| {
                        !c.guest.load(Ordering::Relaxed) && c.connected.load(Ordering::Relaxed)
                    });
                let name = if p.alias.trim().is_empty() {
                    p.host
                } else {
                    p.alias
                };
                (p.host_id, p.slug, name, up)
            })
            .collect()
    }

    /// Whether this peer will tell us when a followed folder changes, which is what
    /// lets the poll drop to a heartbeat. Not a guard: a peer that cannot is polled
    /// at the old cadence rather than refused.
    pub(crate) fn can_push_changes(&self, slug: &str) -> bool {
        self.inner.conns.lock().unwrap().get(slug).is_some_and(|c| {
            c.connected.load(Ordering::Relaxed) && c.supports_git_watch.load(Ordering::Relaxed)
        })
    }

    /// Send one frame with no reply expected. Used to register which folders a
    /// peer should watch for us.
    pub(crate) fn notify_peer(&self, slug: &str, frame: Value) -> Result<(), String> {
        let conn = self
            .inner
            .conns
            .lock()
            .unwrap()
            .get(slug)
            .cloned()
            .ok_or_else(|| PEER_UNKNOWN.to_string())?;
        conn.send(frame.to_string())
    }

    fn limits_conns(&self) -> Vec<Arc<PeerConn>> {
        self.inner
            .conns
            .lock()
            .unwrap()
            .values()
            .filter(|c| {
                c.connected.load(Ordering::Relaxed) && c.supports_limits.load(Ordering::Relaxed)
            })
            .cloned()
            .collect()
    }

    /// Whether any connected peer trades usage limits with this Mac.
    pub(crate) fn trades_limits(&self) -> bool {
        !self.limits_conns().is_empty()
    }

    /// Send this Mac's usage limits to every connected peer that trades them.
    pub(crate) fn send_limits(&self, frame: &str) {
        for conn in self.limits_conns() {
            let _ = conn.send(frame.to_string());
        }
    }

    fn require_feature(
        &self,
        slug: &str,
        has: impl Fn(&PeerConn) -> bool,
        unsupported: &str,
    ) -> Result<(), String> {
        let conn = self
            .inner
            .conns
            .lock()
            .unwrap()
            .get(slug)
            .cloned()
            .ok_or_else(|| PEER_UNKNOWN.to_string())?;
        if !conn.connected.load(Ordering::Relaxed) {
            return Err(PEER_NOT_CONNECTED.to_string());
        }
        if !has(&conn) {
            return Err(unsupported.to_string());
        }
        Ok(())
    }

    /// Send one dedicated frame and block on its reply. The caller supplies the
    /// whole frame (verb + args); the reqId is filled in here so it shares the same
    /// correlation machinery as invoke, config sync and file upload.
    pub(crate) fn peer_request(
        &self,
        slug: &str,
        timeout: Duration,
        frame: Value,
    ) -> Result<Value, String> {
        self.request_blocking(slug, timeout, |req| {
            let mut f = frame;
            f["reqId"] = json!(req);
            f
        })
    }

    /// The display name this Mac knows the peer by — used to name a branch when
    /// the remote HEAD is detached. Read from config, never from the frontend.
    pub(crate) fn peer_alias(&self, slug: &str) -> String {
        self.peer_entry(slug)
            .map(|p| p.alias)
            .filter(|a| !a.trim().is_empty())
            .unwrap_or_else(|| slug.to_string())
    }

    /// Guard: the peer must be connected and its host must speak config sync.
    fn require_sync_peer(&self, slug: &str) -> Result<(), String> {
        let conn = self
            .inner
            .conns
            .lock()
            .unwrap()
            .get(slug)
            .cloned()
            .ok_or_else(|| PEER_UNKNOWN.to_string())?;
        if !conn.connected.load(Ordering::Relaxed) {
            return Err(PEER_NOT_CONNECTED.to_string());
        }
        if !conn.supports_sync.load(Ordering::Relaxed) {
            return Err(sync_unsupported());
        }
        Ok(())
    }

    /// Whether the peer's host advertised configSync2 (revision-aware sync).
    fn supports_sync2(&self, slug: &str) -> bool {
        self.inner
            .conns
            .lock()
            .unwrap()
            .get(slug)
            .map(|c| c.supports_sync2.load(Ordering::Relaxed))
            .unwrap_or(false)
    }

    /// Ask the host for its digest map. A configSync2 exchange carries this Mac's
    /// sidecar id and asks for revisions + tombstones; a legacy exchange asks for
    /// the pre-Phase-2 map.
    fn fetch_remote_map(
        &self,
        slug: &str,
        sync2: bool,
    ) -> Result<crate::peersync::DigestMap, String> {
        let frame = if sync2 {
            json!({ "t": "syncDigest", "v": 2, "device": crate::syncstate::device_id() })
        } else {
            json!({ "t": "syncDigest", "v": 1 })
        };
        let remote_v = self.request_blocking(slug, SYNC_TIMEOUT, |req| {
            let mut f = frame.clone();
            f["reqId"] = json!(req);
            f
        })?;
        serde_json::from_value(remote_v).map_err(|e| format!("bad digest reply: {e}"))
    }

    /// Fetch the requested units' content. A host caps each reply to one message and
    /// lists the rest under `more`, so keep asking until nothing is left; an older
    /// host sends everything at once. Host-side errors (an item too large to send)
    /// are added to `errors`.
    fn fetch_items(
        &self,
        slug: &str,
        mut want: Vec<Value>,
        errors: &mut Vec<String>,
    ) -> Result<Vec<crate::peersync::WireItem>, String> {
        let mut fetched = Vec::new();
        while !want.is_empty() {
            let resp = self.request_blocking(
                slug,
                SYNC_TIMEOUT,
                |req| json!({ "t": "syncFetch", "v": 1, "reqId": req, "items": want }),
            )?;
            let items: Vec<crate::peersync::WireItem> =
                serde_json::from_value(resp.get("items").cloned().unwrap_or_else(|| json!([])))
                    .map_err(|e| format!("bad fetch reply: {e}"))?;
            for e in resp
                .get("errors")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
            {
                if let Some(s) = e.as_str() {
                    errors.push(format!("other {MACHINE}: {s}"));
                }
            }
            if items.is_empty() {
                break;
            }
            fetched.extend(items);
            want = resp
                .get("more")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
        }
        Ok(fetched)
    }

    /// The plan against a peer: revision-based when both sides speak configSync2 and
    /// the host sent its sidecar id, else the legacy mtime plan.
    fn plan_for(
        &self,
        local: &crate::peersync::DigestMap,
        remote: &crate::peersync::DigestMap,
        sync2: bool,
    ) -> Vec<crate::peersync::SyncItem> {
        if sync2 && !remote.device.is_empty() {
            let bases = crate::syncstate::peer_bases(&remote.device);
            crate::peersync::compute_plan_v2(local, remote, &bases)
        } else {
            crate::peersync::compute_plan(local, remote)
        }
    }

    /// Exchange digests with the peer and return the diff plan plus the persisted
    /// last-sync time.
    fn sync_status(&self, slug: &str) -> Result<Value, String> {
        self.require_sync_peer(slug)?;
        let sync2 = self.supports_sync2(slug);
        let remote = self.fetch_remote_map(slug, sync2)?;
        let local = crate::peersync::local_digest_map();
        let items = self.plan_for(&local, &remote, sync2);
        // Heal a passive host's per-peer bases whenever its UI recomputes status.
        // A host that only ever SERVES syncs never refreshes the base for a unit a
        // client pulled from it, so its own preview can over-report "Both changed"
        // until it runs a sync itself. Committing the converged bases here — facts
        // only (units currently equal on both Macs), no item states — closes that
        // gap cheaply and safely.
        if sync2 && !remote.device.is_empty() {
            let bases = crate::peersync::converged_bases(&local, &remote);
            commit_sidecar(&remote.device, &[], &bases);
        }
        let last = self.peer_entry(slug).map(|p| p.last_sync_at).unwrap_or(0);
        let skipped = crate::peersync::skipped_skills(&local, &remote);
        Ok(json!({ "items": items, "lastSyncAt": last, "skippedSkills": skipped }))
    }

    /// Run the sync both directions. The plan is recomputed here against a fresh
    /// digest exchange (the preview the UI showed is advisory), so a config edit
    /// between preview and run can't apply a stale direction. Pulls are applied
    /// after a local backup; pushes are sent for the host to back up + apply. When
    /// both Macs speak configSync2 the revision sidecar is updated for every unit
    /// synced (and every unit already in sync), keyed by the other Mac's id.
    /// `left_out` stays as it is on both.
    fn sync_run(&self, slug: &str, left_out: &[crate::syncpick::LeftOut]) -> Result<Value, String> {
        self.require_sync_peer(slug)?;
        let sync2 = self.supports_sync2(slug);
        let remote = self.fetch_remote_map(slug, sync2)?;
        let local = crate::peersync::local_digest_map();
        let v2 = sync2 && !remote.device.is_empty();
        let self_id = local.device.clone();
        let remote_id = remote.device.clone();
        let plan = crate::syncpick::without(self.plan_for(&local, &remote, sync2), left_out);
        // Units that resolved as a both-sides change (one version won, a backup of
        // the other was kept), threaded out so an unattended run can surface them.
        let conflicts: Vec<crate::peersync::SyncItem> = plan
            .iter()
            .filter(|i| i.conflict && !crate::peersync::is_folds_unit(&i.kind, &i.name))
            .cloned()
            .collect();
        let (to_local, to_remote): (Vec<_>, Vec<_>) =
            plan.into_iter().partition(|i| i.direction == "toLocal");

        let mut applied = 0u64;
        let mut pushed = 0u64;
        let mut errors: Vec<String> = Vec::new();
        let mut backup_path = String::new();
        let mut item_updates: Vec<(String, crate::syncstate::ItemState)> = Vec::new();
        let mut base_updates: Vec<(String, crate::syncstate::BaseState)> = Vec::new();

        if !to_local.is_empty() {
            let live: Vec<&crate::peersync::SyncItem> =
                to_local.iter().filter(|i| !i.deleted).collect();
            let req_items: Vec<Value> = live
                .iter()
                .map(|i| json!({ "kind": i.kind, "name": i.name }))
                .collect();
            let fetched = self.fetch_items(slug, req_items, &mut errors)?;
            match crate::peersync::backup_before(
                to_local.iter().map(|i| (i.kind.as_str(), i.name.as_str())),
            ) {
                Ok(path) => {
                    backup_path = path;
                    for it in &fetched {
                        let key = crate::peersync::item_key(&it.kind, &it.name);
                        match crate::peersync::apply_item(it) {
                            Ok(ap) => {
                                applied += 1;
                                if v2 {
                                    if let Some(rd) = remote.get(&it.kind, &it.name) {
                                        let local_rev = local
                                            .get(&it.kind, &it.name)
                                            .map(|d| d.rev)
                                            .unwrap_or(0);
                                        let (istate, base) = crate::syncstate::received_state(
                                            &rd.hash, rd.rev, &rd.device, false, &ap.stored,
                                            local_rev, &self_id,
                                        );
                                        item_updates.push((key.clone(), istate));
                                        base_updates.push((key, base));
                                    }
                                }
                            }
                            Err(e) => errors.push(format!("{}/{}: {e}", it.kind, it.name)),
                        }
                    }
                    for i in to_local.iter().filter(|i| i.deleted) {
                        let key = crate::peersync::item_key(&i.kind, &i.name);
                        match crate::peersync::delete_item(&i.kind, &i.name) {
                            Ok(()) => {
                                applied += 1;
                                if v2 {
                                    if let Some(rd) = remote.get(&i.kind, &i.name) {
                                        let local_rev =
                                            local.get(&i.kind, &i.name).map(|d| d.rev).unwrap_or(0);
                                        let (istate, base) = crate::syncstate::received_state(
                                            "", rd.rev, &rd.device, true, "", local_rev, &self_id,
                                        );
                                        item_updates.push((key.clone(), istate));
                                        base_updates.push((key, base));
                                    }
                                }
                            }
                            Err(e) => errors.push(format!("{}/{}: {e}", i.kind, i.name)),
                        }
                    }
                    if let Some(app) = self.app() {
                        let _ = app.emit("projects-changed", ());
                        let _ = app.emit("templates-changed", ());
                        let landed = to_local.iter().map(|i| (i.kind.as_str(), i.name.as_str()));
                        crate::skillsync_kept::announce(&app, landed);
                    }
                }
                Err(e) => errors.push(format!("local backup failed: {e}")),
            }
        }

        // Persist the pull results and the bases of units already in sync BEFORE any
        // push traffic: a push failure below must neither roll these back nor, if the
        // syncApply request errors and returns early, drop sidecar updates for pulls
        // that already reached disk.
        if v2 {
            for (k, b) in crate::peersync::converged_bases(&local, &remote) {
                base_updates.push((k, b));
            }
            commit_sidecar(&remote_id, &item_updates, &base_updates);
        }

        if !to_remote.is_empty() {
            // (sidecar key, wire item, base to record once the host has applied it)
            let mut wire: Vec<(String, Value, Option<crate::syncstate::BaseState>)> = Vec::new();
            for i in &to_remote {
                let key = crate::peersync::item_key(&i.kind, &i.name);
                let ld = local.get(&i.kind, &i.name);
                if i.deleted {
                    let (rev, device) = ld
                        .map(|d| (d.rev, d.device.clone()))
                        .unwrap_or((0, String::new()));
                    let w = crate::peersync::WireItem {
                        kind: i.kind.clone(),
                        name: i.name.clone(),
                        enc: "text".into(),
                        content: String::new(),
                        mtime: 0,
                        deleted: true,
                        rev,
                        device,
                        secret: None,
                    };
                    if let Ok(val) = serde_json::to_value(&w) {
                        let base = v2.then(|| crate::syncstate::BaseState {
                            rev,
                            digest: String::new(),
                            deleted: true,
                        });
                        wire.push((key, val, base));
                    }
                } else {
                    match crate::peersync::read_item(&i.kind, &i.name) {
                        Ok(mut w) => {
                            if let Some(d) = ld {
                                w.rev = d.rev;
                                w.device = d.device.clone();
                            }
                            if let Ok(val) = serde_json::to_value(&w) {
                                let base = ld.filter(|_| v2).map(|d| crate::syncstate::BaseState {
                                    rev: d.rev,
                                    digest: d.hash.clone(),
                                    deleted: false,
                                });
                                wire.push((key, val, base));
                            }
                        }
                        Err(e) => errors.push(format!("read {}/{}: {e}", i.kind, i.name)),
                    }
                }
            }
            let sizes: Vec<usize> = wire
                .iter()
                .map(|(_, val, _)| val.to_string().len())
                .collect();
            let (batches, too_large) = crate::syncbatch::group(&sizes);
            for i in too_large {
                errors.push(crate::syncbatch::too_large_error(&wire[i].0, sizes[i]));
            }
            let ver = if v2 { 2 } else { 1 };
            for batch in batches {
                let items: Vec<&Value> = batch.iter().map(|&i| &wire[i].1).collect();
                let sent = items.len();
                let dev = self_id.clone();
                let resp = self.request_blocking(slug, SYNC_APPLY_TIMEOUT, |req| {
                    json!({ "t": "syncApply", "v": ver, "reqId": req, "device": dev, "items": items })
                })?;
                let host_applied = resp.get("applied").and_then(Value::as_u64).unwrap_or(0);
                pushed += host_applied;
                let host_errors = resp.get("errors").and_then(Value::as_array);
                let host_error_count = host_errors.map(|a| a.len()).unwrap_or(0);
                if let Some(errs) = host_errors {
                    for e in errs {
                        if let Some(s) = e.as_str() {
                            errors.push(format!("other {MACHINE}: {s}"));
                        }
                    }
                }
                // Record a batch's bases only when the host applied ALL of it
                // cleanly. On any partial failure skip every one, so the next run
                // re-plans them as local-moved fast-forwards and cleanly retries the
                // push rather than inferring the wrong direction from a stale host
                // copy.
                if v2 && push_fully_applied(sent, host_applied, host_error_count) {
                    let bases: Vec<(String, crate::syncstate::BaseState)> = batch
                        .iter()
                        .filter_map(|&i| wire[i].2.clone().map(|b| (wire[i].0.clone(), b)))
                        .collect();
                    commit_sidecar(&remote_id, &[], &bases);
                }
            }
        }

        {
            let mut cfg = self.inner.config.lock().unwrap();
            if let Some(p) = cfg.peers.iter_mut().find(|p| p.slug == slug) {
                p.last_sync_at = crate::status::now_millis();
            }
            let snapshot = cfg.clone();
            drop(cfg);
            let _ = peer::save_config(&snapshot);
        }
        emit_state_changed(self);
        Ok(json!({
            "applied": applied,
            "pushed": pushed,
            "errors": errors,
            "conflicts": conflicts,
            "backupPath": backup_path,
        }))
    }
}

// --- auto-sync engine host ----------------------------------------------------

/// The client hub is the auto-sync engine's I/O surface: it knows which peers opted
/// in, their live gating state, and drives the same `sync_run` the manual button
/// uses. See autosync.rs.
impl crate::autosync::AutoSyncHost for PeerClientHub {
    fn auto_slugs(&self) -> Vec<String> {
        self.inner
            .config
            .lock()
            .unwrap()
            .peers
            .iter()
            .filter(|p| p.auto_sync)
            .map(|p| p.slug.clone())
            .collect()
    }

    fn gates(&self, slug: &str) -> crate::autosync::Gates {
        let (auto_sync, enabled, pinned) = self
            .peer_entry(slug)
            .map(|p| (p.auto_sync, p.enabled, p.tls_fp.is_some()))
            .unwrap_or((false, false, false));
        let conns = self.inner.conns.lock().unwrap();
        let conn = conns.get(slug);
        crate::autosync::Gates {
            auto_sync,
            enabled,
            connected: conn
                .map(|c| c.connected.load(Ordering::Relaxed))
                .unwrap_or(false),
            supports_sync2: conn
                .map(|c| c.supports_sync2.load(Ordering::Relaxed))
                .unwrap_or(false),
            pinned,
        }
    }

    fn run_sync(&self, slug: &str) -> Result<crate::autosync::RunReport, String> {
        self.sync_run(slug, &[])
            .map(|v| parse_run_report(&v))
    }

    fn emit_result(&self, slug: &str, report: &crate::autosync::RunReport) {
        if let Some(app) = self.app() {
            let _ = app.emit(
                "peer-autosync-result",
                json!({
                    "slug": slug,
                    "applied": report.applied,
                    "pushed": report.pushed,
                    "errors": report.errors,
                    "conflicts": report.conflicts,
                    "backupPath": report.backup_path,
                }),
            );
        }
    }
}

/// Extract the auto-sync report fields from a `sync_run` result JSON. Pure over the
/// value so it can be unit-tested against the exact shape `sync_run` returns.
fn parse_run_report(v: &Value) -> crate::autosync::RunReport {
    let strings = |k: &str| {
        v.get(k)
            .and_then(Value::as_array)
            .map(|a| {
                a.iter()
                    .filter_map(|x| x.as_str().map(str::to_string))
                    .collect()
            })
            .unwrap_or_default()
    };
    crate::autosync::RunReport {
        applied: v.get("applied").and_then(Value::as_u64).unwrap_or(0),
        pushed: v.get("pushed").and_then(Value::as_u64).unwrap_or(0),
        errors: strings("errors"),
        conflicts: v
            .get("conflicts")
            .and_then(|c| serde_json::from_value(c.clone()).ok())
            .unwrap_or_default(),
        backup_path: v
            .get("backupPath")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string(),
    }
}

// --- sync sidecar helpers -----------------------------------------------------

/// Whether a syncApply fully succeeded, so the client may record the pushed units'
/// bases. All-or-nothing: any host-side error, or fewer applied than sent, means
/// skip every push base so the next run re-plans and retries the push.
fn push_fully_applied(sent: usize, host_applied: u64, host_error_count: usize) -> bool {
    host_error_count == 0 && host_applied == sent as u64
}

/// Write the given item states and bases (bases keyed under `remote_id`) to the
/// sidecar in one locked read-modify-write. A no-op when there is nothing to store.
fn commit_sidecar(
    remote_id: &str,
    items: &[(String, crate::syncstate::ItemState)],
    bases: &[(String, crate::syncstate::BaseState)],
) {
    if items.is_empty() && bases.is_empty() {
        return;
    }
    crate::syncstate::mutate(|s| {
        for (k, istate) in items {
            s.set_item(k, istate.clone());
        }
        for (k, base) in bases {
            s.set_base(remote_id, k, base.clone());
        }
        (true, ())
    });
}

// --- lifecycle ----------------------------------------------------------------

/// Store the app handle and open a connection for every enabled peer. Called once
/// from lib.rs setup after the shared config is loaded.
pub fn start(hub: PeerClientHub, app: AppHandle) {
    // Before opening anything: a previous run that was killed rather than quit
    // left its ssh forwards running, and they hold a local port and a session on
    // the server until the machine reboots.
    crate::peertunnel::reap_orphaned_forwards();
    *hub.inner.app.lock().unwrap() = Some(app);
    removal::start(hub.clone());
    let peers = hub.inner.config.lock().unwrap().peers.clone();
    for p in peers {
        if p.enabled {
            hub.start_conn(&p.slug);
        }
    }
    hub.start_joined();
}

/// Retire all connection threads on app exit.
pub fn stop(hub: &PeerClientHub) {
    let conns: Vec<Arc<PeerConn>> = hub.inner.conns.lock().unwrap().values().cloned().collect();
    for conn in conns {
        conn.enabled.store(false, Ordering::SeqCst);
        conn.generation.fetch_add(1, Ordering::SeqCst);
        conn.fail_pending("app exiting");
        // An ssh forward is a CHILD PROCESS, not a thread: retiring the connection
        // that used it leaves it running, re-parented to init, holding a session on
        // the server and a local port for as long as the machine is up. One per
        // launch adds up fast on a dev build.
        if let Some(tunnel) = conn.tunnel.lock().unwrap().take() {
            tunnel.stop();
        }
    }
    hub.inner.conns.lock().unwrap().clear();
}

pub(crate) fn emit_state_changed(hub: &PeerClientHub) {
    if let Some(app) = hub.app() {
        let _ = app.emit("peer-state-changed", ());
    }
}

/// The auto-sync engine, if it has been set up (managed state). A no-op seam
/// before startup and in test/headless contexts without the engine.
fn autosync_engine(app: Option<&AppHandle>) -> Option<crate::autosync::Engine> {
    app?.try_state::<crate::autosync::Engine>()
        .map(|s| s.inner().clone())
}

// --- connection thread --------------------------------------------------------

/// What a disconnected peers row shows: its error and its SSH forward's state.
type Shown = (String, &'static str);

impl PeerConn {
    fn shown(&self) -> Shown {
        let tunnel = self
            .tunnel
            .lock()
            .unwrap()
            .as_ref()
            .map_or("", |t| t.state().as_str());
        (self.last_error.lock().unwrap().clone(), tunnel)
    }
}

/// Whether a dial that ended changes what the peers rows show. A machine that's
/// away fails the same way every 30 s, and each `peer-state-changed` reloads the
/// window's lists and every phone's machine list. A retired connection always
/// tells: its row goes or starts over.
fn shows_change(was_up: bool, retired: bool, told: Option<&Shown>, now: &Shown) -> bool {
    was_up || retired || told != Some(now)
}

fn run_conn(hub: PeerClientHub, conn: Arc<PeerConn>, generation: u64) {
    let mut backoff = BACKOFF_MIN;
    let mut told: Option<Shown> = None;
    loop {
        if !conn.enabled.load(Ordering::SeqCst)
            || conn.generation.load(Ordering::SeqCst) != generation
        {
            return;
        }
        let Some(entry) = hub.session_entry(&conn.slug) else {
            return; // peer was removed from config
        };
        match connect_session(&hub, &conn, generation, &entry) {
            Ok(()) => backoff = BACKOFF_MIN, // clean end after a live session
            Err(e) => {
                // The machine removed this one: it goes from the list here too.
                if e == peer::REVOKED && !hub.is_joined(&conn.slug) {
                    hub.drop_revoked_peer(&conn.slug);
                    return;
                }
                // A host that no longer knows a guest won't again: it restarted,
                // or let it go while this machine was away.
                if e == "unauthorized" && hub.is_joined(&conn.slug) {
                    hub.end_joined(&conn.slug, "unavailable");
                }
                *conn.last_error.lock().unwrap() = e;
            }
        }
        let was_up = conn.connected.swap(false, Ordering::Relaxed);
        conn.supports_sync.store(false, Ordering::Relaxed);
        conn.supports_sync2.store(false, Ordering::Relaxed);
        *conn.out.lock().unwrap() = None;
        if let Some(app) = hub.app() {
            crate::signin::peers::gone(&app, &conn.slug);
            crate::mail_stopped::peers::gone(&app, &conn.slug);
        }
        conn.phones.lock().unwrap().clear();
        crate::porttunnel::drop_client_conn(&conn.slug);
        conn.fail_pending(PEER_DISCONNECTED);
        let retired = !conn.enabled.load(Ordering::SeqCst)
            || conn.generation.load(Ordering::SeqCst) != generation;
        let now = conn.shown();
        if shows_change(was_up, retired, told.as_ref(), &now) {
            emit_state_changed(&hub);
        }
        told = Some(now);
        if retired {
            return;
        }
        std::thread::sleep(backoff);
        backoff = (backoff * 2).min(BACKOFF_MAX);
    }
}

// --- encrypted transport (wss with a pinned self-signed leaf) -----------------
//
// A paired host presents its own long-lived leaf (the same cert the mobile server
// uses — see remotetls.rs). The client pins that leaf by SHA-256: an entry with a
// stored `tls_fp` connects wss-only and verifies it, never downgrading; an entry
// without one (paired before this shipped, or via tap-to-approve) connects wss
// capturing the leaf and pins it after the host proves the shared token, and falls
// back to plaintext only if the TLS layer itself fails — an old host still on the
// transitional plaintext acceptor. `peertls.rs` holds the rustls verifiers.

/// Stable, user-facing markers for a failed pin. Shown verbatim in the peer row's
/// status; deliberately in product terms (no transport jargon), and about a
/// "machine" rather than a Mac — a peer is just as often a Linux host now.
const IDENTITY_CHANGED: &str = "Its identity changed. Remove it and pair again";
const IDENTITY_UNVERIFIED: &str =
    "Couldn't verify that machine's identity. Get a fresh invite and try again";
/// The handshake never got as far as a certificate. Named separately because they
/// answer a completely different question than the two above — and the silent one
/// is its own case: a stranger holding the port (a stray file server, say) accepts
/// the connection and then waits for a request line that never comes, so lpm's
/// handshake ends in a read timeout rather than a refusal.
const HANDSHAKE_HUNG_UP: &str =
    "the connection closed before that machine answered — lpm may not be running there";
const HANDSHAKE_SILENT: &str = "something is listening on that port, but it never answered as lpm";
/// The same silence from a machine this one is paired with, on the port it paired
/// on: far likelier its own lpm, stuck or busy, than a stranger.
const PAIRED_SILENT: &str = "Not responding — lpm there may be busy or stuck";

/// One client connection's transport: a raw socket (legacy plaintext host) or a
/// pinned/captured TLS session. One concrete type keeps the session loop monomorphic.
enum ClientStream {
    Plain(TcpStream),
    Tls(Box<rustls::StreamOwned<rustls::ClientConnection, TcpStream>>),
}

impl ClientStream {
    fn tcp(&self) -> &TcpStream {
        match self {
            ClientStream::Plain(s) => s,
            ClientStream::Tls(t) => t.get_ref(),
        }
    }
}

impl Read for ClientStream {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        match self {
            ClientStream::Plain(s) => s.read(buf),
            ClientStream::Tls(t) => t.read(buf),
        }
    }
}

impl Write for ClientStream {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        match self {
            ClientStream::Plain(s) => s.write(buf),
            ClientStream::Tls(t) => t.write(buf),
        }
    }
    fn flush(&mut self) -> io::Result<()> {
        match self {
            ClientStream::Plain(s) => s.flush(),
            ClientStream::Tls(t) => t.flush(),
        }
    }
}

type ClientWs = WebSocket<ClientStream>;

/// Open a socket, optionally capping the TCP connect (per-candidate dials), and set
/// the handshake read timeout. `None` timeout uses the OS default (the persistent
/// reconnect path).
fn tcp_connect(host: &str, port: u16, timeout: Option<Duration>) -> Result<TcpStream, String> {
    let tcp = if crate::netif::tailscale_ip().is_some() {
        // The Tailscale app routes tailnet addresses itself. It may be on a
        // different tailnet than the built-in node, so that is the fallback.
        os_connect(host, port, timeout).or_else(|e| {
            crate::tailnet_dial::dial(host, port, timeout)
                .and_then(Result::ok)
                .ok_or(e)
        })?
    } else {
        match crate::tailnet_dial::dial(host, port, timeout) {
            Some(through_tailnet) => through_tailnet?,
            None => os_connect(host, port, timeout)?,
        }
    };
    let _ = tcp.set_nodelay(true);
    let _ = tcp.set_read_timeout(Some(HANDSHAKE_TIMEOUT));
    Ok(tcp)
}

fn os_connect(host: &str, port: u16, timeout: Option<Duration>) -> Result<TcpStream, String> {
    Ok(match timeout {
        Some(t) => {
            let addr = (host, port)
                .to_socket_addrs()
                .map_err(|e| e.to_string())?
                .next()
                .ok_or_else(|| format!("could not resolve {host}"))?;
            TcpStream::connect_timeout(&addr, t).map_err(|e| e.to_string())?
        }
        None => TcpStream::connect((host, port)).map_err(|e| e.to_string())?,
    })
}

/// An IPv6 address goes in brackets, or its last part would read as the port.
fn ws_url(host: &str, port: u16) -> String {
    match host.split('%').next() {
        Some(address) if address.contains(':') => format!("ws://[{address}]:{port}/"),
        _ => format!("ws://{host}:{port}/"),
    }
}

/// Complete the WebSocket handshake over a live TLS session. The TLS handshake has
/// already run (via `complete_io`), so the leaf was verified/captured before this.
fn finish_tls_ws(
    conn: rustls::ClientConnection,
    tcp: TcpStream,
    host: &str,
    port: u16,
) -> Result<ClientWs, String> {
    let tls = rustls::StreamOwned::new(conn, tcp);
    let url = ws_url(host, port);
    let (ws, _) =
        tungstenite::client(url, ClientStream::Tls(Box::new(tls))).map_err(|e| e.to_string())?;
    Ok(ws)
}

/// What a failed pinned handshake actually was.
///
/// rustls reports a rejected leaf and a socket that died through the same
/// `io::Error`, and calling all of them a pin failure is how "the host isn't
/// listening" reached people as "couldn't verify its identity — get a fresh
/// invite". Over an SSH forward the two are especially easy to confuse: ssh
/// accepts on the local port whether or not anything answers on the far end, so a
/// host with no peer port up looks exactly like one that hung up mid-handshake.
/// Only a certificate rejection is an identity problem.
fn handshake_error(e: &io::Error, mismatch_err: &str) -> String {
    let refused_pin = e
        .get_ref()
        .and_then(|inner| inner.downcast_ref::<rustls::Error>())
        .is_some_and(|err| matches!(err, rustls::Error::InvalidCertificate(_)));
    if refused_pin {
        return mismatch_err.to_string();
    }
    match e.kind() {
        io::ErrorKind::UnexpectedEof
        | io::ErrorKind::ConnectionReset
        | io::ErrorKind::ConnectionAborted
        | io::ErrorKind::BrokenPipe => HANDSHAKE_HUNG_UP.to_string(),
        io::ErrorKind::WouldBlock | io::ErrorKind::TimedOut if mismatch_err == IDENTITY_CHANGED => {
            PAIRED_SILENT.to_string()
        }
        io::ErrorKind::WouldBlock | io::ErrorKind::TimedOut => HANDSHAKE_SILENT.to_string(),
        _ => format!("could not open a secure connection: {e}"),
    }
}

/// wss, verifying the host's leaf against `fp`. A TCP-reach failure surfaces as-is;
/// a handshake failure is classified — `mismatch_err` only when the leaf was
/// actually refused. Never downgrades to plaintext.
fn dial_pinned(
    host: &str,
    port: u16,
    fp: &str,
    timeout: Option<Duration>,
    mismatch_err: &'static str,
) -> Result<ClientWs, String> {
    let mut tcp = tcp_connect(host, port, timeout)?;
    let mut conn = rustls::ClientConnection::new(
        crate::peertls::pinned_client_config(fp),
        crate::peertls::server_name(),
    )
    .map_err(|e| e.to_string())?;
    conn.complete_io(&mut tcp)
        .map_err(|e| handshake_error(&e, mismatch_err))?;
    finish_tls_ws(conn, tcp, host, port)
}

/// wss accepting any leaf and recording its fingerprint. Used for an unpinned entry
/// (trust is deferred to the caller, which pins only after the host also proves the
/// shared token). Returns `(ws, capturedFingerprint)`.
fn dial_capture(
    host: &str,
    port: u16,
    timeout: Option<Duration>,
) -> Result<(ClientWs, String), String> {
    let mut tcp = tcp_connect(host, port, timeout)?;
    let slot = Arc::new(Mutex::new(None));
    let mut conn = rustls::ClientConnection::new(
        crate::peertls::capturing_client_config(slot.clone()),
        crate::peertls::server_name(),
    )
    .map_err(|e| e.to_string())?;
    conn.complete_io(&mut tcp).map_err(|e| e.to_string())?;
    let fp = slot
        .lock()
        .unwrap()
        .clone()
        .ok_or_else(|| "no peer certificate captured".to_string())?;
    let ws = finish_tls_ws(conn, tcp, host, port)?;
    Ok((ws, fp))
}

/// Plaintext WebSocket — the transitional path for a host that predates the
/// encrypted channel (its acceptor answers the TLS ClientHello as garbage).
fn dial_plain(host: &str, port: u16, timeout: Option<Duration>) -> Result<ClientWs, String> {
    let tcp = tcp_connect(host, port, timeout)?;
    let url = ws_url(host, port);
    let (ws, _) = tungstenite::client(url, ClientStream::Plain(tcp)).map_err(|e| e.to_string())?;
    Ok(ws)
}

/// At most this many of a host's own addresses are kept for it.
const MAX_ADDRS: usize = 8;

/// The addresses a host gave for itself that another machine could dial: each
/// once, never loopback, and not `host`, which is dialled anyway.
fn usable_addrs(addrs: impl IntoIterator<Item = String>, host: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for addr in addrs {
        let addr = addr.trim().to_string();
        let local = addr.eq_ignore_ascii_case("localhost")
            || addr
                .parse::<std::net::IpAddr>()
                .is_ok_and(|ip| ip.is_loopback() || ip.is_unspecified());
        if addr.is_empty() || local || addr == host || out.contains(&addr) {
            continue;
        }
        out.push(addr);
        if out.len() == MAX_ADDRS {
            break;
        }
    }
    out
}

/// Where to dial a peer, in order: the address that answered last time, the one
/// it was paired at, then the others it reported. A machine that left home goes
/// on reaching its peer over Tailscale without waiting on the home address first.
fn dial_order(entry: &PeerEntry, last_host: Option<&str>) -> Vec<String> {
    let known: Vec<&String> = std::iter::once(&entry.host).chain(&entry.addrs).collect();
    let mut order: Vec<String> = Vec::new();
    if let Some(last) = last_host.filter(|h| known.iter().any(|k| k.as_str() == *h)) {
        order.push(last.to_string());
    }
    for h in known {
        if !order.contains(h) {
            order.push(h.clone());
        }
    }
    order
}

/// Dial each address in turn and keep the first that answers, with the address.
/// All but the last get a short connect cap, so one that can't be reached from
/// this network doesn't hold up the next; a lone address keeps the OS default.
/// When none answers, the first one's error is the one reported.
fn dial_first<T>(
    hosts: &[String],
    mut dial: impl FnMut(&str, Option<Duration>) -> Result<T, String>,
) -> Result<(T, String), String> {
    let mut first_err: Option<String> = None;
    for (i, host) in hosts.iter().enumerate() {
        let cap = (i + 1 < hosts.len()).then_some(CONNECT_TIMEOUT);
        match dial(host, cap) {
            Ok(v) => return Ok((v, host.clone())),
            Err(e) => {
                first_err.get_or_insert(e);
            }
        }
    }
    Err(first_err.unwrap_or_else(|| "no address to dial".to_string()))
}

/// Bring this peer's SSH forward up (idempotent) and return the local port to
/// dial.
fn ensure_tunnel(conn: &Arc<PeerConn>, entry: &PeerEntry) -> Result<u16, String> {
    let tunnel = {
        let mut slot = conn.tunnel.lock().unwrap();
        let stale = slot
            .as_ref()
            .map(|t| !t.matches(&entry.ssh, entry.port))
            .unwrap_or(true);
        if stale {
            if let Some(old) = slot.take() {
                old.stop();
            }
            *slot = Some(crate::peertunnel::Tunnel::new(
                entry.ssh.clone(),
                entry.port,
            ));
        }
        slot.as_ref().unwrap().clone()
    };
    tunnel.start();
    tunnel.wait_until_up(
        TUNNEL_WAIT,
        "could not open the SSH connection to this host",
    )
}

/// Same dial, against an endpoint the caller resolved — which is the forwarded
/// `127.0.0.1:<local>` when this peer is reached over SSH. The pinned certificate
/// is the host's either way: the tunnel moves bytes, it doesn't terminate TLS, so
/// nothing about identity changes when the address does.
fn dial_endpoint(
    host: &str,
    port: u16,
    entry: &PeerEntry,
    timeout: Option<Duration>,
) -> Result<(ClientWs, bool, Option<String>), String> {
    match entry.tls_fp.as_deref() {
        Some(fp) => {
            let ws = dial_pinned(host, port, fp, timeout, IDENTITY_CHANGED)?;
            Ok((ws, true, None))
        }
        None => match dial_capture(host, port, timeout) {
            Ok((ws, fp)) => Ok((ws, true, Some(fp))),
            Err(_) => {
                let ws = dial_plain(host, port, timeout)?;
                Ok((ws, false, None))
            }
        },
    }
}

/// The pairing dial for the tap-to-approve flow: `wss` capturing the host's leaf,
/// or plaintext against an old host. Returns the captured fingerprint (`Some` over
/// TLS) so a successful pair can pin it at pair time.
fn dial_reciprocal(
    host: &str,
    port: u16,
    timeout: Option<Duration>,
) -> Result<(ClientWs, Option<String>), String> {
    match dial_capture(host, port, timeout) {
        Ok((ws, fp)) => Ok((ws, Some(fp))),
        Err(_) => Ok((dial_plain(host, port, timeout)?, None)),
    }
}

/// The `tls_fp` to persist after a connection authenticates. An already-pinned entry
/// keeps its pin (`None` = no change); an unpinned entry pins the captured leaf once
/// the host proved the shared token — but never over a plaintext fallback.
fn pin_after_auth(existing: Option<&str>, was_tls: bool, leaf_fp: Option<&str>) -> Option<String> {
    if existing.is_some() || !was_tls {
        return None;
    }
    leaf_fp.map(str::to_string)
}

/// Record a pin-after-auth fingerprint on the peer entry (locked read-modify-write,
/// then persist + notify). A no-op when the entry is gone or already holds it.
fn persist_tls_fp(hub: &PeerClientHub, slug: &str, fp: &str) {
    persist_entry(hub, slug, |p| {
        let changed = p.tls_fp.as_deref() != Some(fp);
        p.tls_fp = Some(fp.to_string());
        changed
    });
}

/// Change a saved machine's entry; saved and shown only when `change` says it
/// changed something.
fn persist_entry(hub: &PeerClientHub, slug: &str, change: impl FnOnce(&mut PeerEntry) -> bool) {
    let mut cfg = hub.inner.config.lock().unwrap();
    let Some(entry) = cfg.peers.iter_mut().find(|p| p.slug == slug) else {
        return;
    };
    if !change(entry) {
        return;
    }
    let snapshot = cfg.clone();
    drop(cfg);
    let _ = peer::save_config(&snapshot);
    emit_state_changed(hub);
}

/// Record what the host said about itself on this auth. Written on every connect,
/// not just pairing, so an entry stored before hosts reported these fills in by
/// itself — and so a host that was updated, or moved to another machine under the
/// same identity, doesn't go on claiming the old values.
///
/// All fields in one pass because they arrive together: on a first connect after
/// an upgrade they are all new, and saving more than once would write the config
/// and wake every listener repeatedly for a single event.
fn persist_host_report(hub: &PeerClientHub, slug: &str, ready: &Value) {
    persist_entry(hub, slug, |p| apply_host_report(p, ready));
}

/// An empty string means "not reported", never "cleared". `hostHeadless` is taken
/// as sent, absence included: a build that doesn't send it predates Linux
/// desktops, and a machine that went back to one is a host again.
fn apply_host_report(p: &mut PeerEntry, ready: &Value) -> bool {
    let reported = |k: &str| ready.get(k).and_then(Value::as_str).unwrap_or("");
    let changed = [
        (&mut p.platform, reported("hostPlatform")),
        (&mut p.version, reported("hostVersion")),
        (&mut p.phone_server_id, reported("phoneServerId")),
    ]
    .into_iter()
    .fold(false, |changed, (field, value)| {
        if value.is_empty() || field.as_str() == value {
            return changed;
        }
        *field = value.to_string();
        true
    });
    // Absent from a host that predates it: keep what pairing stored.
    let addrs = ready
        .get("hostAddrs")
        .and_then(Value::as_array)
        .map(|list| {
            let reported = list.iter().filter_map(Value::as_str).map(str::to_string);
            usable_addrs(reported, &p.host)
        });
    let changed = match addrs {
        Some(addrs) if addrs != p.addrs => {
            p.addrs = addrs;
            true
        }
        _ => changed,
    };
    // Absent while it's on no home network: keep the one it can be woken on.
    let wake = crate::wakeonlan::reported(ready);
    let changed = if wake.is_empty() || wake == p.wake {
        changed
    } else {
        p.wake = wake;
        true
    };
    let changed = match crate::hosttimezone::reported(ready) {
        zone @ Some(_) if zone != p.time_zone => {
            p.time_zone = zone;
            true
        }
        _ => changed,
    };
    let headless = ready.get("hostHeadless").and_then(Value::as_bool);
    if p.headless == headless {
        return changed;
    }
    p.headless = headless;
    true
}

/// A server running lpm with nobody at it, as `isLinuxHost` reads it in the app.
/// One that doesn't say whether it is headless is: until lpm shipped as a Linux
/// desktop app, every one of them was.
pub(crate) fn is_linux_host(p: &PeerEntry) -> bool {
    p.platform == "linux" && p.headless != Some(false)
}

/// Whether lpm on this peer is ours to update or remove over SSH. Never on a
/// Linux or Windows desktop: its lpm came from a package, and the host installer
/// would put a second app beside it on the same `~/.lpm`. Every other peer keeps
/// what it had before desktops shipped there, a Linux one that doesn't say
/// whether it is headless included.
pub(crate) fn manages_host_install(p: &PeerEntry) -> bool {
    match p.platform.as_str() {
        "windows" => false,
        "linux" => is_linux_host(p),
        _ => true,
    }
}

fn desktop_peer_refusal(p: &PeerEntry, action: &str) -> String {
    let name = if p.alias.trim().is_empty() {
        p.ssh.destination()
    } else {
        p.alias.clone()
    };
    format!("lpm on {name} is the desktop app, not a host — {action} on that machine")
}

/// Dial, authenticate, then run the read/write loop until the socket drops. Ok
/// means a session ran and ended; Err means we never got connected.
fn connect_session(
    hub: &PeerClientHub,
    conn: &Arc<PeerConn>,
    generation: u64,
    entry: &PeerEntry,
) -> Result<(), String> {
    // An SSH-reached peer is dialled through its forward, not at its own address:
    // the host is bound to loopback on its own machine and has no port we could
    // reach directly. Bringing the tunnel up is part of connecting, and a tunnel
    // that won't come up is reported as itself rather than as "host offline".
    let mut found = None;
    let (mut ws, was_tls, captured_fp) = if entry.ssh.is_set() {
        let port = ensure_tunnel(conn, entry)?;
        dial_endpoint("127.0.0.1", port, entry, None)?
    } else {
        let last = conn.last_host.lock().unwrap().clone();
        let order = dial_order(entry, last.as_deref());
        // With the network still to be asked, no address is worth the long wait.
        let look = conn.moved.due(entry);
        let dialled = dial_first(&order, |h, cap| {
            dial_endpoint(h, entry.port, entry, cap.or(look.then_some(CONNECT_TIMEOUT)))
        });
        let (dialled, host) = match dialled {
            Err(e) if look => {
                let (dialled, host, port) = conn.moved.dial(hub, entry, &order, e)?;
                found = Some((host.clone(), port));
                (dialled, host)
            }
            known => known?,
        };
        *conn.last_host.lock().unwrap() = Some(host);
        dialled
    };
    ws.send(Message::text(
        json!({ "t": "auth", "deviceId": entry.device_id, "token": entry.token,
            "hostId": peer::local_host_id() })
        .to_string(),
    ))
    .map_err(|e| e.to_string())?;

    // First frame must be `ready`; anything else (or an error) means auth failed.
    let ready = loop {
        match ws.read() {
            Ok(m) if m.is_text() => break m.to_text().unwrap_or_default().to_string(),
            Ok(m) if m.is_close() => return Err("closed during auth".to_string()),
            Ok(_) => continue,
            Err(e) => return Err(e.to_string()),
        }
    };
    let rv: Value = serde_json::from_str(&ready).unwrap_or(Value::Null);
    if rv.get("t").and_then(Value::as_str) != Some("ready") {
        let err = rv
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or("authentication failed");
        return Err(err.to_string());
    }
    // The host proved the shared token. Pin the leaf we captured if this entry was
    // not already pinned (an unpinned upgrade or a fresh unpinned pairing); a pinned
    // entry took the verifying wss path above and needs no change. Auth failure
    // returned already, so a stranger answering the port is never pinned.
    if let Some(fp) = pin_after_auth(entry.tls_fp.as_deref(), was_tls, captured_fp.as_deref()) {
        persist_tls_fp(hub, &conn.slug, &fp);
    }
    if let Some((host, port)) = &found {
        persist_entry(hub, &conn.slug, |p| moved::keep(p, host, *port));
    }
    conn.moved.settle(found.map(|(host, _)| host));
    persist_host_report(hub, &conn.slug, &rv);
    let guest = hub.is_joined(&conn.slug);
    conn.guest.store(guest, Ordering::Relaxed);
    if let Some(share) = rv.get("share").filter(|_| guest) {
        hub.note_share_info(&conn.slug, share);
    }
    // Whoever shared a tab is a stranger: nothing a feature would hand over is theirs.
    let features = rv
        .get("features")
        .filter(|_| !guest)
        .and_then(Value::as_array);
    let has_feature = |name: &str| {
        features
            .map(|a| a.iter().any(|f| f.as_str() == Some(name)))
            .unwrap_or(false)
    };
    conn.supports_sync.store(
        has_feature(crate::peersync::SYNC_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_sync2.store(
        has_feature(crate::peersync::SYNC_FEATURE2),
        Ordering::Relaxed,
    );
    conn.supports_git_bring.store(
        has_feature(crate::gitbringhost::GIT_BRING_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_git_follow.store(
        has_feature(crate::gitbringhost::GIT_FOLLOW_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_git_watch.store(
        has_feature(crate::gitwatchhost::GIT_WATCH_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_ignored_sync.store(
        has_feature(crate::ignoredhost::IGNORED_SYNC_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_remote_pair.store(
        has_feature(crate::peer::REMOTE_PAIR_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_file_upload.store(
        has_feature(crate::peeruploadhost::FILE_UPLOAD_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_file_save.store(
        has_feature(crate::hostfilesave::FILE_SAVE_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_file_put.store(
        has_feature(crate::fileput::FILE_PUT_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_media_range.store(
        has_feature(crate::mediapeer::MEDIA_RANGE_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_media_audio.store(
        has_feature(crate::mediapeer::MEDIA_AUDIO_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_file_range.store(
        has_feature(crate::peerread::FILE_RANGE_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_self_update.store(
        has_feature(crate::peerupdate::SELF_UPDATE_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_update_review.store(
        has_feature(crate::peerupdate::REVIEW_FEATURE),
        Ordering::Relaxed,
    );
    *conn.update_wait.lock().unwrap() = rv["updateWait"].clone();
    // A host too old to say follows stable releases.
    conn.beta_updates.store(
        rv.get("hostUpdateChannel").and_then(Value::as_str) == Some("beta"),
        Ordering::Relaxed,
    );
    conn.supports_host_settings.store(
        has_feature(crate::peersettings::ALL_HOST_SETTINGS_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_host_folders.store(
        has_feature(crate::hostfolders::HOST_FOLDERS_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_host_folder_folds.store(
        has_feature(crate::hostfolders::HOST_FOLDER_FOLDS_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_job_skills
        .store(has_feature(crate::jobs::skill::FEATURE), Ordering::Relaxed);
    conn.supports_host_jobs.store(
        has_feature(crate::hostjobs::HOST_JOBS_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_port_tunnel.store(
        has_feature(crate::porttunnel::PORT_TUNNEL_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_phone_relay.store(
        has_feature(crate::remote::relayed::PHONE_RELAY_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_limits.store(
        has_feature(crate::agent_limits_share::LIMITS_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_tab_share.store(
        has_feature(crate::tabshare::TAB_SHARE_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_agent_files
        .store(has_feature(crate::agentfiles::FEATURE), Ordering::Relaxed);
    conn.supports_handoff.store(
        has_feature(crate::handoffhost::HANDOFF_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_handoff_memory.store(
        has_feature(crate::handoffhost::HANDOFF_MEMORY_FEATURE),
        Ordering::Relaxed,
    );
    conn.supports_agent_exec
        .store(has_feature(crate::agentexec::FEATURE), Ordering::Relaxed);
    conn.supports_agent_code
        .store(has_feature(crate::peer::CODE_FEATURE), Ordering::Relaxed);
    conn.supports_worktree_from
        .store(has_feature(crate::worktree_start::FEATURE), Ordering::Relaxed);
    conn.supports_video_setup
        .store(has_feature(crate::video_setup::FEATURE), Ordering::Relaxed);
    conn.supports_wake
        .store(has_feature(crate::wakeonlan::FEATURE), Ordering::Relaxed);
    conn.keeps_terminals.store(
        has_feature(crate::termkeep::KEEPS_TERMINALS_FEATURE),
        Ordering::Relaxed,
    );
    *conn.agent_policy.lock().unwrap() = rv
        .get("agentFiles")
        .filter(|_| !guest)
        .and_then(|p| serde_json::from_value(p.clone()).ok())
        .unwrap_or_default();
    *conn.host_home.lock().unwrap() = rv
        .get("hostHome")
        .filter(|_| !guest)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();

    let (tx, rx) = mpsc::sync_channel::<String>(OUT_QUEUE);
    *conn.out.lock().unwrap() = Some(tx);
    conn.connected.store(true, Ordering::Relaxed);
    hub.wake_over(&conn.slug);
    conn.last_error.lock().unwrap().clear();
    let woken = conn.clone();
    let watch =
        InboundWatch::start(ws.get_ref().tcp(), move || woken.wake()).map_err(|e| e.to_string())?;
    // Re-subscribe every terminal the frontend currently has open, so a reconnect
    // transparently resumes them: each `sub` carries the offset already applied,
    // so a pane whose screen survived the drop gets only the bytes it missed.
    let resubscribe: Vec<String> = conn.attached.lock().unwrap().iter().cloned().collect();
    for id in &resubscribe {
        let _ = ws.write(Message::text(conn.sub_frame(id)));
    }
    let app = hub.app();
    // Sign-in requests already waiting there, which no event will announce.
    if let Some(app) = app.as_ref().filter(|_| !guest) {
        crate::signin::peers::refresh(app, &conn.slug);
        crate::mail_stopped::peers::refresh(app, &conn.slug, None);
    }
    // This Mac's usage limits, which the host answers with its own.
    if let Some(app) = app
        .as_ref()
        .filter(|_| conn.supports_limits.load(Ordering::Relaxed))
    {
        let _ = ws.write(Message::text(crate::agent_limits_share::frame(app)));
    }
    // The host let go of this Mac's control when the link dropped. Presenting
    // again restores its place without taking a terminal from a host window.
    if let Some(control) = app
        .as_ref()
        .and_then(|a| a.try_state::<crate::control::ControlState>())
    {
        for id in &resubscribe {
            if control
                .owner_of(&format!("peer-{}-{id}", conn.slug))
                .is_some()
            {
                let _ = ws.write(Message::text(control_frame(id, "present")));
            }
        }
    }
    let _ = ws.flush();
    if !guest {
        conn.shares_sync_switch
            .store(rv.get("autoSync").is_some(), Ordering::Relaxed);
        syncswitch::take_from_host(hub, &conn.slug, &rv["autoSync"]);
        syncswitch::announce(hub, &conn.slug);
    }
    emit_state_changed(hub);
    crate::hostautoupdate::nudge();

    // A reconnect is a sync trigger: the peer just became reachable and its feature
    // flags are stored, so an auto-enabled peer reconciles now (and its backoff
    // resets). Gating still applies — a non-configSync2 or unpinned peer is skipped.
    if let Some(engine) = autosync_engine(app.as_ref()) {
        engine.notify_connected(&conn.slug);
    }
    // Same for followed projects: the Mac is reachable again, so drop any backoff
    // that built up while it was not and check it now. Called outside the conns
    // lock — the follow scheduler reads connection state, so the two must not nest.
    if let Some(engine) = app
        .as_ref()
        .and_then(|a| a.try_state::<crate::gitfollow::Engine>())
    {
        engine.nudge();
    }
    conn.health.reset();
    let mut last_ping = Instant::now();
    let mut last_heard = Instant::now();
    // While the host sends something here (a terminal's output, a file's
    // blocks), the loop reads the socket itself, waiting up to POLL for the
    // next burst and sending what was queued in between, as it always did.
    // Once the host is quiet for LINGER it hands the socket to `watch` and
    // sleeps until a frame is queued for the host, the host sends again, or a
    // second passes: an idle link wakes about once a second, and a busy one
    // once per burst. A request of a run goes out at once (`write_out`), so the
    // next one doesn't wait out POLL behind the ones before.
    let mut pace = Pace::new(POLL);
    let mut reading = true;
    let mut woke = false;
    let _ = ws.get_ref().tcp().set_read_timeout(Some(POLL));
    'main: loop {
        if !conn.enabled.load(Ordering::SeqCst)
            || conn.generation.load(Ordering::SeqCst) != generation
        {
            let _ = ws.close(None);
            let _ = ws.flush();
            return Ok(());
        }
        if !reading && watch.arrived() {
            reading = true;
            let _ = ws.get_ref().tcp().set_read_timeout(Some(POLL));
        }
        loop {
            match rx.try_recv() {
                Ok(s) if s.is_empty() => woke = true,
                Ok(s) => {
                    if write_out(&mut ws, conn, &mut pace, s).is_err() {
                        break 'main;
                    }
                }
                Err(TryRecvError::Empty) => break,
                Err(TryRecvError::Disconnected) => break 'main,
            }
        }
        if last_heard.elapsed() >= SILENCE_LIMIT {
            break;
        }
        if last_ping.elapsed() >= PING_INTERVAL {
            if write_out(&mut ws, conn, &mut pace, json!({ "t": "ping" }).to_string()).is_err() {
                break;
            }
            conn.health.pinged();
            last_ping = Instant::now();
        }
        if conn.health.changed(last_heard.elapsed()) {
            emit_state_changed(hub);
        }
        if pace.due(Instant::now()) {
            let _ = ws.flush();
        }
        if reading && !pace.hurrying(Instant::now()) {
            match ws.read() {
                Ok(msg) => {
                    last_heard = Instant::now();
                    if !heard(conn, app.as_ref(), msg)? {
                        break;
                    }
                }
                Err(WsError::Io(ref e)) if nothing_yet(e.kind()) => {
                    if last_heard.elapsed() >= LINGER {
                        reading = false;
                        let _ = ws.flush();
                        watch.resume();
                    }
                }
                Err(_) => break,
            }
            continue;
        }
        if reading {
            // In a hurry: only what is here already, so the queue isn't kept
            // waiting on the next burst.
            let _ = ws.get_ref().tcp().set_nonblocking(true);
            let open = loop {
                match ws.read() {
                    Ok(msg) => {
                        last_heard = Instant::now();
                        match heard(conn, app.as_ref(), msg) {
                            Ok(true) => {}
                            other => break other,
                        }
                    }
                    Err(WsError::Io(ref e)) if nothing_yet(e.kind()) => {
                        break Ok(true)
                    }
                    Err(_) => break Ok(false),
                }
            };
            let _ = ws.get_ref().tcp().set_nonblocking(false);
            if !open? {
                break;
            }
            reading = false;
            let _ = ws.flush();
            watch.resume();
        }
        // A wake the drain took may be the watch's: its bytes are read at the top.
        if std::mem::take(&mut woke) {
            continue;
        }
        match pace.wait(&rx) {
            Woke::Frame(s) if !s.is_empty() => {
                if write_out(&mut ws, conn, &mut pace, s).is_err() {
                    break;
                }
            }
            Woke::Frame(_) | Woke::Tick => {}
            Woke::Gone => break,
        }
    }
    Ok(())
}

/// Handle one message from the host: false once it closed the link, an error
/// when it removed this machine.
fn heard(conn: &Arc<PeerConn>, app: Option<&AppHandle>, msg: Message) -> Result<bool, String> {
    if msg.is_close() {
        return Ok(false);
    }
    if msg.is_text() {
        if let Ok(txt) = msg.to_text() {
            if is_revoked(txt) {
                return Err(peer::REVOKED.to_string());
            }
            handle_frame(conn, app, txt);
        }
    }
    Ok(true)
}

fn write_out(ws: &mut ClientWs, conn: &PeerConn, pace: &mut Pace, frame: String) -> Result<(), ()> {
    if conn.in_run.swap(false, Ordering::Relaxed) {
        pace.hurry(Instant::now(), crate::peer::QUICK_FOR);
    }
    ws.write(Message::text(frame)).map_err(|_| ())?;
    pace.wrote();
    Ok(())
}

/// The host's word, mid-session, that it removed this machine.
fn is_revoked(txt: &str) -> bool {
    txt.len() < 64
        && txt.contains(peer::REVOKED)
        && serde_json::from_str::<Value>(txt).is_ok_and(|v| {
            v.get("t").and_then(Value::as_str) == Some("error")
                && v.get("error").and_then(Value::as_str) == Some(peer::REVOKED)
        })
}

/// What an `exit` frame becomes here, in order. `gone` means the host has no such
/// terminal at all (it restarted since), which the pane handles differently from
/// a program that ended — so it is told first, then the exit every pane expects.
fn exit_events(slug: &str, id: &str, frame: &Value) -> Vec<(String, Value)> {
    let code = frame.get("code").and_then(Value::as_i64).unwrap_or(0) as i32;
    let mut events = Vec::with_capacity(2);
    if frame.get("gone").and_then(Value::as_bool) == Some(true) {
        events.push((format!("pty-gone-peer-{slug}-{id}"), Value::Null));
    }
    events.push((format!("pty-exit-peer-{slug}-{id}"), json!(code)));
    events
}

/// Route one frame the host pushed: terminal output/seed/exit re-emit under the
/// prefixed event names; forwarded global events go on the per-peer wrapper
/// channel; invoke results resolve their waiting caller.
fn handle_frame(conn: &Arc<PeerConn>, app: Option<&AppHandle>, txt: &str) {
    let v: Value = match serde_json::from_str(txt) {
        Ok(v) => v,
        Err(_) => return,
    };
    let slug = &conn.slug;
    let t = v.get("t").and_then(Value::as_str).unwrap_or_default();
    // Whoever shared a tab is a stranger to this machine, not a paired one: its
    // frames reach that tab and nothing else here.
    if conn.guest.load(Ordering::Relaxed) && !share::GUEST_FRAMES.contains(&t) {
        return;
    }
    match t {
        "pong" => conn.health.ponged(),
        // The host says a followed folder moved. It is only a wake-up: the
        // scheduler still asks what the state is before acting on it.
        "gitFollowChanged" => {
            if let (Some(app), Some(cwd)) = (app, v.get("cwd").and_then(Value::as_str)) {
                if let Some(engine) = app.try_state::<crate::gitfollow::Engine>() {
                    engine.note_remote_change(slug, cwd);
                }
            }
        }
        // A step of an update this Mac asked the peer to install. Relayed as is;
        // the caller waiting on the request's `result` is the one that ends it.
        "selfUpdateProgress" => {
            if let Some(app) = app {
                crate::peermacupdate::relay_progress(app, slug, &v);
            }
        }
        crate::tell_when::desktop::DONE_FRAME => {
            if let Some(app) = app {
                let alias = app.state::<PeerClientHub>().peer_alias(slug);
                crate::tell_when::desktop::from_peer(app, slug, &alias, &v);
            }
        }
        "phoneOut" | "phoneClose" => phone::route(conn, &v),
        "hostPort" => {
            if let Some(app) = app {
                hostport::follow(&app.state::<PeerClientHub>(), slug, &v);
            }
        }
        "tcpData" | "tcpClose" => {
            let t = v.get("t").and_then(Value::as_str).unwrap_or_default();
            crate::porttunnel::handle_client(slug, t, &v);
        }
        "limits" => {
            if let Some(app) = app {
                crate::agent_limits_share::from_host(app, &v);
            }
        }
        // The host changed what this Mac's agents may copy there.
        "agentPolicy" => agentfiles::note_policy(conn, app, &v["policy"]),
        // The config-sync switch was flipped there: the two machines share one.
        "autoSync" => {
            if let Some(app) = app {
                syncswitch::take_from_host(&app.state::<PeerClientHub>(), slug, &v);
            }
        }
        // What a command an agent here runs there printed.
        "agentExecOut" => crate::agentexec::route_output(&v),
        "agentExecState" => crate::agentexec::route_state(&v),
        "result" => {
            let Some(req) = v.get("reqId").and_then(Value::as_u64) else {
                return;
            };
            let ok = v.get("ok").and_then(Value::as_bool).unwrap_or(false);
            let value = v.get("value").cloned().unwrap_or(Value::Null);
            let result = if ok {
                Ok(value)
            } else {
                Err(value
                    .as_str()
                    .map(str::to_string)
                    .unwrap_or_else(|| value.to_string()))
            };
            if let Some(p) = conn.pending.lock().unwrap().get(&req).cloned() {
                *p.done.lock().unwrap() = Some(result);
                p.cv.notify_all();
            }
        }
        // Answer to `sub`, replayed as ordinary output before live `o` frames.
        //
        // `reset: true` — `d` is a fresh replay onto a cleared screen, so it is
        // prefixed with SCREEN_RESET. Anything less leaves the emulator in whatever
        // buffer and margins the previous session had while the replayed slice —
        // which can start mid-escape-sequence — addresses rows absolutely,
        // scattering the output.
        //
        // `reset: false` — `d` is exactly the bytes missed since the `from` we
        // sent, appended to a screen that survived the drop. It must be applied
        // untouched; clearing here would erase the very screen it continues.
        //
        // A host that sends neither field predates the contract: its `d` is always
        // a full replay, so it takes the reset path.
        "seed" => {
            if let (Some(app), Some(id)) = (app, v.get("id").and_then(Value::as_str)) {
                let d = v.get("d").and_then(Value::as_str).unwrap_or_default();
                let off = v.get("off").and_then(Value::as_u64);
                let reset =
                    off.is_none() || v.get("reset").and_then(Value::as_bool).unwrap_or(true);
                let chunk = if reset {
                    conn.anchor_offset(id, off);
                    format!("{SCREEN_RESET}{d}")
                } else {
                    conn.extend_offset(id, off, d.as_bytes().len());
                    d.to_string()
                };
                // Size background tabs and shared screens before replaying the bytes.
                note_size(conn, app, id, &v);
                let _ = app.emit(&format!("pty-output-peer-{slug}-{id}"), chunk);
            }
        }
        "o" => {
            if let (Some(app), Some(id)) = (app, v.get("id").and_then(Value::as_str)) {
                let d = v.get("d").and_then(Value::as_str).unwrap_or_default();
                let off = v.get("off").and_then(Value::as_u64);
                conn.extend_offset(id, off, d.as_bytes().len());
                let _ = app.emit(&format!("pty-output-peer-{slug}-{id}"), d);
            }
        }
        "size" => {
            if let (Some(app), Some(id)) = (app, v.get("id").and_then(Value::as_str)) {
                note_size(conn, app, id, &v);
            }
        }
        // Who holds a terminal a window here shows: a window on the host, a
        // phone or another Mac, named by `elsewhere`, or this Mac when it's null.
        "owner" => {
            if let (Some(app), Some(id)) = (app, v.get("id").and_then(Value::as_str)) {
                let elsewhere = v.get("elsewhere").and_then(Value::as_str);
                crate::control::note_away(app, &format!("peer-{slug}-{id}"), elsewhere);
            }
        }
        "shareInfo" => {
            if let Some(hub) = app.and_then(|a| a.try_state::<PeerClientHub>()) {
                hub.note_share_info(slug, &v);
            }
        }
        "shareEnded" => {
            if let Some(hub) = app.and_then(|a| a.try_state::<PeerClientHub>()) {
                let reason = v.get("reason").and_then(Value::as_str).unwrap_or("stopped");
                hub.end_joined(slug, reason);
            }
        }
        "exit" => {
            if let Some(id) = v.get("id").and_then(Value::as_str) {
                conn.end_stream(id);
                if let Some(app) = app {
                    for (event, payload) in exit_events(slug, id, &v) {
                        let _ = app.emit(&event, payload);
                    }
                }
            }
        }
        "evt" => {
            if let Some(app) = app {
                let name = v.get("name").and_then(Value::as_str).unwrap_or_default();
                let payload = v.get("payload").cloned().unwrap_or(Value::Null);
                let _ = app.emit(
                    &format!("peer-evt-{slug}"),
                    json!({ "name": name, "payload": payload }),
                );
                // A headless host can't chime for its own agents — nobody is at it
                // — so it hands the transition here and this Mac plays it, under
                // this Mac's sound settings. Only hosts that can't play send it, so
                // a peer Mac chiming for itself is never doubled up here.
                //
                // Both payload shapes are read: a host from before names rode
                // along sends the bare value, and going silent on it would look
                // like the feature was never built.
                if name == crate::sound::STATUS_SOUND_EVENT {
                    // Off this thread: it is the peer's single read loop, and it
                    // also drains outbound frames. Blocking it on a sound would
                    // stall terminal output for the whole connection.
                    //
                    // A banner goes out with it when this Mac isn't in front. The
                    // chime is gone the moment it plays, so on its own it only
                    // reaches someone already at the machine — which is the one
                    // case a headless host's agent doesn't need help reaching.
                    if let Some(sound) = crate::sound::StatusSound::from_payload(&payload) {
                        let (app, slug) = (app.clone(), slug.to_string());
                        std::thread::spawn(move || {
                            let alias = app.state::<PeerClientHub>().peer_alias(&slug);
                            crate::statusroute::announce_from_peer(&app, &slug, &alias, &sound);
                        });
                    }
                }
                if name == crate::updateidle::SCHEDULED_EVENT {
                    *conn.update_wait.lock().unwrap() = payload.clone();
                    let _ = app.emit("peer-state-changed", ());
                }
                crate::peermacupdate::relay_event(app, slug, name, &payload);
                if matches!(name, "projects-changed" | "status-changed") {
                    crate::remote_machines::notify_changed(app);
                }
                if name == crate::keepawake_headsup::HEADS_UP_EVENT {
                    crate::keepawake_headsup::from_peer(app, slug, &payload);
                }
                if matches!(
                    name,
                    crate::disk::auto::DONE_EVENT | crate::disk::auto::LOW_EVENT
                ) {
                    crate::disk::auto::from_peer(app, slug, name, &payload);
                }
                if name == crate::ci_watch::RESULT_EVENT {
                    crate::ci_watch::from_peer(app, slug, &payload);
                }
                if name == crate::answervideo::DONE_EVENT {
                    crate::answervideo::from_peer(app, slug, &payload);
                }
                if name == crate::signin::relay_host::RELAY_EVENT {
                    crate::signin::relay::from_host(app, slug, &payload);
                }
                if name == crate::signin::approval::REQUEST_EVENT {
                    crate::signin::peers::refresh(app, slug);
                }
                if name == crate::sendto::FAILED_EVENT {
                    crate::sendto::from_peer(app, slug, &payload);
                }
                if name == crate::mail_stopped::EVENT {
                    crate::mail_stopped::peers::from_peer(app, slug, &payload);
                }
                if name == crate::signin::missed::MISSED_EVENT {
                    crate::signin::missed::from_peer(app, slug, &payload);
                }
                // Someone asks to join a tab a paired Mac shared on the host, which
                // brings this window up as asking would on a machine of its own.
                if name == crate::tabshare::KNOCK_EVENT {
                    crate::lifecycle::show_main(app);
                }
                // A forwarded config-change event is a remote sync trigger: the
                // other Mac edited its projects/templates or wrote session memory,
                // so an auto-enabled peer reconciles shortly after. Lossy forwarding
                // only ever delays this (the connect + anti-entropy triggers are the
                // safety net). When that Mac keeps the two in sync as well, it syncs
                // its own edits, and a second run from here would only read every
                // project and skill on both again.
                if matches!(
                    name,
                    "projects-changed"
                        | "templates-changed"
                        | "memory-changed"
                        | crate::lpm_commands_cmds::CHANGED_EVENT
                        | crate::lpm_commands_folds::CHANGED_EVENT
                ) {
                    if !syncswitch::sends_its_own_changes(app, conn) {
                        if let Some(engine) = autosync_engine(Some(app)) {
                            engine.notify_remote_change(slug);
                        }
                    }
                }
            }
        }
        _ => {}
    }
}

/// A pane driving the PTY size ignores this event. A guest also needs the
/// dimensions when it opens a shared tab after the replay arrived.
fn note_size(conn: &PeerConn, app: &AppHandle, id: &str, v: &Value) {
    let Some((cols, rows)) = share::reported_size(v) else {
        return;
    };
    if conn.guest.load(Ordering::Relaxed) {
        conn.sizes
            .lock()
            .unwrap()
            .insert(id.to_string(), (cols, rows));
    }
    let _ = app.emit(
        &format!("pty-size-peer-{}-{id}", conn.slug),
        json!({ "cols": cols, "rows": rows }),
    );
}

// --- prefixed-id parsing ------------------------------------------------------

/// Split a peer-prefixed terminal id `peer-{8hex}-{rawId}` into (slug, rawId).
/// Returns None for a malformed id or a non-hex slug.
pub(crate) fn parse_prefixed(id: &str) -> Option<(String, String)> {
    let rest = id.strip_prefix("peer-")?;
    if rest.len() < 9 {
        return None;
    }
    let (slug, tail) = rest.split_at(8);
    if !slug.chars().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let raw = tail.strip_prefix('-')?;
    if raw.is_empty() {
        return None;
    }
    Some((slug.to_string(), raw.to_string()))
}

// --- frontend commands --------------------------------------------------------

/// Pair with a new host, given one or more candidate addresses (an invite may
/// carry a LAN IP and a Tailscale IP): dial each in order until one pairs, persist
/// that working address with the token + slug, and open its connection. If `alias`
/// is blank the host's own name (from the paired reply) is used.
/// Update the lpm on an SSH-reached host: re-run the published installer there.
/// Only meaningful for a host we can reach — a peer we merely dial has no way for
/// us to run anything on it, and saying so beats a confusing failure.
///
/// This RESTARTS lpm on that machine, which ends every agent running on it. The
/// caller is responsible for having said so.
/// `Ok(null)` when done, or `{ "needs": … }` when the host's sudo wants a
/// password, which the caller asks for and sends back as `sudo_password`.
#[tauri::command]
pub async fn peer_update_host(
    hub: State<'_, PeerClientHub>,
    slug: String,
    sudo_password: Option<String>,
) -> Result<Value, String> {
    let hub = hub.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let target = {
            let cfg = hub.inner.config.lock().unwrap();
            let p = cfg
                .peers
                .iter()
                .find(|p| p.slug == slug)
                .ok_or_else(|| "that host is no longer configured".to_string())?;
            if !manages_host_install(p) {
                return Err(desktop_peer_refusal(p, "update it"));
            }
            p.ssh.clone()
        };
        if !target.is_set() {
            return Err("lpm can only update a host it reaches over SSH".into());
        }
        let password = sudo_password.as_deref().filter(|p| !p.is_empty());
        let result = crate::hostautoupdate::exclusive(&hub, &slug, HostWork::Install, || {
            crate::peerssh::update_with(&target, password)
        });
        crate::peersshsetup::host_job(&target, password, result)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// The other half of "add a Linux host": take lpm off the machine again and stop
/// tracking it here. Adding it was one click and one string, so undoing it cannot
/// be a list of paths to delete by hand — a server someone tried lpm on should be
/// as easy to give back as it was to borrow.
///
/// The host is cleaned up FIRST and the entry dropped only on success: a failed
/// removal that had already forgotten the machine would leave an install nothing
/// here can reach, let alone retry.
///
/// `purge_data` also deletes the host's `~/.lpm` — project config, session memory
/// and its pairing identity. The caller is responsible for having said so.
#[tauri::command]
pub async fn peer_uninstall_host(
    hub: State<'_, PeerClientHub>,
    slug: String,
    purge_data: bool,
    sudo_password: Option<String>,
) -> Result<Value, String> {
    let hub_state = hub.inner().clone();
    let removal_slug = slug.clone();
    let outcome = tauri::async_runtime::spawn_blocking(move || {
        let (target, was_enabled) = {
            let cfg = hub_state.inner.config.lock().unwrap();
            let p = cfg
                .peers
                .iter()
                .find(|p| p.slug == removal_slug)
                .ok_or_else(|| "that host is no longer configured".to_string())?;
            if !manages_host_install(p) {
                return Err(desktop_peer_refusal(p, "uninstall it"));
            }
            (p.ssh.clone(), p.enabled)
        };
        if !target.is_set() {
            return Err("lpm can only remove itself from a host it reaches over SSH".into());
        }
        // Before the ssh: the supervised forward keeps redialling a machine whose
        // app is being stopped, and its retries would race the removal.
        hub_state.stop_conn(&removal_slug, "removing lpm from this host");
        let password = sudo_password.as_deref().filter(|p| !p.is_empty());
        let removed = crate::hostautoupdate::exclusive(&hub_state, &removal_slug, HostWork::Remove, || {
            crate::peerssh::uninstall(&target, purge_data, password)
        });
        // A removal that failed leaves a host that is still there and still ours
        // to talk to. Without this it would sit disconnected with nothing saying
        // why, and the only way back would be toggling it off and on.
        if removed.is_err() && was_enabled {
            hub_state.start_conn(&removal_slug);
        }
        crate::peersshsetup::host_job(&target, password, removed)
    })
    .await
    .map_err(|e| e.to_string())??;
    if !outcome.is_null() {
        return Ok(outcome);
    }
    hub.drop_peer(&slug, PEER_REMOVED, Tell::Nothing)?;
    Ok(hub.peers_state())
}

/// Add a Linux host: reach it over SSH, install lpm if it isn't there, and pair
/// through a forward — the flow that replaces "download a tarball, run three
/// commands, copy a secret out of a terminal". Each step is reported on
/// `server-setup-progress` under `setup_id`; `answers` carries what the user
/// was asked on an earlier run (see `peersshsetup`).
#[tauri::command]
pub async fn peer_add_ssh_host(
    app: AppHandle,
    hub: State<'_, PeerClientHub>,
    target: crate::peertunnel::SshTarget,
    alias: String,
    install: bool,
    answers: crate::peersshsetup::Answers,
    setup_id: String,
) -> Result<Value, String> {
    let hub = hub.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let report = |p: crate::peersshsetup::Progress| {
            let mut payload = serde_json::to_value(p).unwrap_or(Value::Null);
            payload["id"] = json!(setup_id);
            let _ = app.emit(crate::peersshsetup::PROGRESS_EVENT, payload);
        };
        crate::peersshsetup::add_host(&hub, &target, &alias, install, &answers, &report)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn peer_add(
    hub: State<'_, PeerClientHub>,
    hosts: Vec<String>,
    port: u16,
    code: String,
    alias: String,
    fp: Option<String>,
    opens_this: Option<bool>,
) -> Result<Value, String> {
    let hub = hub.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        pair_with_invite(&hub, hosts, port, code, alias, fp, opens_this == Some(true))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Ask a discovered Mac to pair via tap-to-approve (no invite). Emits
/// `peer-pair-pending` with the SAS to compare, then answers with the new slug,
/// or with why it didn't pair. Off the UI thread.
#[tauri::command]
pub async fn peer_pair_request(
    hub: State<'_, PeerClientHub>,
    hosts: Vec<String>,
    port: u16,
) -> Result<Value, String> {
    let hub = hub.inner().clone();
    tauri::async_runtime::spawn_blocking(move || hub.pair_request_blocking(hosts, port))
        .await
        .map_err(|e| e.to_string())?
}

/// Cancel an in-flight tap-to-approve request; the blocking loop notices on its
/// next poll tick and closes the socket (which the host reads as a hang-up).
#[tauri::command]
pub fn peer_pair_cancel(hub: State<'_, PeerClientHub>) {
    hub.inner.pair_gen.fetch_add(1, Ordering::SeqCst);
}

pub(crate) fn add_peer_blocking(
    hub: &PeerClientHub,
    hosts: Vec<String>,
    port: u16,
    code: String,
    alias: String,
    invite_fp: Option<String>,
) -> Result<Value, String> {
    pair_with_invite(hub, hosts, port, code, alias, invite_fp, false)
}

/// Dial each candidate host in turn, pair with the first that answers, persist the
/// working address + token + slug + host id, and open its connection. Shared by the
/// invite path (`peer_add`) and the reciprocal reverse-dial from peer.rs, so it must
/// stay blocking and self-contained (callers run it off the UI thread). `opens_this`
/// lets the other machine open this one too, and the answer says what came of that.
fn pair_with_invite(
    hub: &PeerClientHub,
    hosts: Vec<String>,
    port: u16,
    code: String,
    alias: String,
    invite_fp: Option<String>,
    opens_this: bool,
) -> Result<Value, String> {
    let port = if port == 0 { 8766 } else { port };
    let known = hub.known_device(&hosts, port, invite_fp.as_deref());
    let asked_at = crate::status::now_millis();
    let mut back = bothways::PairsBack::NotAsked;
    let (host, device_id, token, slug, host_name, host_id) = first_successful(&hosts, |h| {
        dial_pair(
            h,
            port,
            &code,
            invite_fp.as_deref(),
            known.as_deref(),
            opens_this,
            |ws, reply| {
                back = if !opens_this {
                    bothways::PairsBack::NotAsked
                } else if !bothways::waits_for_invite(reply) {
                    bothways::PairsBack::TooOld
                } else if bothways::offer(hub, ws) {
                    bothways::PairsBack::Yes
                } else {
                    bothways::PairsBack::No
                };
            },
        )
    })?;
    let alias = if alias.trim().is_empty() {
        hub.kept_alias(&host_id, invite_fp.as_deref())
            .unwrap_or(host_name)
    } else {
        alias
    };
    let (name, paired_id) = (alias.clone(), host_id.clone());
    {
        let mut cfg = hub.inner.config.lock().unwrap();
        cfg.peers.push(PeerEntry {
            slug: slug.clone(),
            alias,
            addrs: usable_addrs(hosts.iter().cloned(), &host),
            host,
            port,
            device_id,
            token,
            host_id,
            // A pasted invite carrying a fingerprint pins the host up front (its cert
            // was verified during the pairing handshake below). Without one, this stays
            // None and the first authed session pins the captured leaf.
            tls_fp: invite_fp,
            enabled: true,
            last_sync_at: 0,
            auto_sync: false,
            auto_sync_at: 0,
            // Left for the auth below to fill: `start_conn` runs immediately and
            // every `ready` reports it, so this takes the same back-fill path as
            // an entry paired before hosts sent a platform at all.
            platform: String::new(),
            headless: None,
            time_zone: None,
            version: String::new(),
            phone_server_id: String::new(),
            ssh: Default::default(),
            wake: Vec::new(),
        });
    }
    hub.keep_newest(&slug)?;
    hub.start_conn(&slug);
    emit_state_changed(hub);
    if back == bothways::PairsBack::Yes {
        back = bothways::wait_for(hub, &paired_id, asked_at);
    }
    Ok(json!({ "slug": slug, "name": name, "opensThis": back.as_str() }))
}

/// Whether `p` is the machine `host_id`, or the one behind the certificate `fp`:
/// one that lost its pairings comes back under a new id, with its old certificate.
fn same_machine(p: &PeerEntry, host_id: &str, fp: Option<&str>) -> bool {
    (!host_id.is_empty() && p.host_id == host_id) || (fp.is_some() && p.tls_fp.as_deref() == fp)
}

/// The entries a fresh pairing under `slug` supersedes: earlier ones under the
/// same slug, and any for the same machine under another slug.
fn superseded(peers: &[PeerEntry], slug: &str) -> Vec<usize> {
    let Some(newest) = peers.iter().rposition(|p| p.slug == slug) else {
        return Vec::new();
    };
    let now = &peers[newest];
    (0..peers.len())
        .filter(|&i| {
            i != newest
                && (peers[i].slug == slug
                    || same_machine(&peers[i], &now.host_id, now.tls_fp.as_deref()))
        })
        .collect()
}

/// Why a pairing dial failed: the machine wasn't reached, or it was and said no
/// — which another of its addresses won't change.
enum DialFailure {
    Unreachable(String),
    Refused(String),
}

/// What a refusal tells the person pairing. A code that doesn't match is the
/// usual one: mistyped, used by someone else first, or replaced by a newer invite.
fn refusal_message(error: &str) -> String {
    if error == "pairing rejected" {
        "That invite didn't work: its code was mistyped, already used, more than \
         10 minutes old, or replaced by a newer invite. Check the code, or create a new invite on that Mac."
            .to_string()
    } else {
        error.to_string()
    }
}

/// Try each candidate host in order with `dial`; the first success wins, returning
/// (workingHost, deviceId, token, slug, hostName, hostId). A machine that answers
/// and refuses ends it there; if none answers, the last failure is surfaced.
/// Split out from `peer_add` so the ordering/fallback is unit-testable without
/// real sockets.
fn first_successful<F>(
    hosts: &[String],
    mut dial: F,
) -> Result<(String, String, String, String, String, String), String>
where
    F: FnMut(&str) -> Result<(String, String, String, String, String), DialFailure>,
{
    let mut last_err = "no candidate addresses".to_string();
    for host in hosts {
        match dial(host) {
            Ok((device_id, token, slug, host_name, host_id)) => {
                return Ok((host.clone(), device_id, token, slug, host_name, host_id))
            }
            Err(DialFailure::Refused(e)) => return Err(refusal_message(&e)),
            Err(DialFailure::Unreachable(e)) => last_err = e,
        }
    }
    Err(format!("could not reach that machine: {last_err}"))
}

/// One-shot pairing handshake, returning (deviceId, token, slug, hostName, hostId).
/// An invite fingerprint pins the host during the handshake (wss-only, verified —
/// the token is exchanged over a proven channel); without one the handshake goes
/// over wss unpinned, or plaintext against an old host, and the pin is established on
/// the first authed session instead. `on_paired` sees the reply while the socket is
/// still open, once it is complete.
fn dial_pair(
    host: &str,
    port: u16,
    code: &str,
    invite_fp: Option<&str>,
    replaces: Option<&str>,
    pairs_back: bool,
    on_paired: impl FnOnce(&mut ClientWs, &Value),
) -> Result<(String, String, String, String, String), DialFailure> {
    let unreachable = |e: String| DialFailure::Unreachable(e);
    let mut ws = match invite_fp {
        Some(f) => dial_pinned(host, port, f, Some(CONNECT_TIMEOUT), IDENTITY_UNVERIFIED)
            .map_err(unreachable)?,
        None => match dial_capture(host, port, Some(CONNECT_TIMEOUT)) {
            Ok((ws, _fp)) => ws,
            Err(_) => dial_plain(host, port, Some(CONNECT_TIMEOUT)).map_err(unreachable)?,
        },
    };
    ws.send(Message::text(
        json!({ "t": "pair", "code": code, "name": local_name(), "hostId": peer::local_host_id(),
            "platform": peer::platform_id(), "replaces": replaces, "pairsBack": pairs_back })
        .to_string(),
    ))
    .map_err(|e| unreachable(e.to_string()))?;
    let reply = loop {
        match ws.read() {
            Ok(m) if m.is_text() => break m.to_text().unwrap_or_default().to_string(),
            Ok(m) if m.is_close() => return Err(unreachable("host closed the connection".into())),
            Ok(_) => continue,
            Err(e) => return Err(unreachable(e.to_string())),
        }
    };
    let v: Value = serde_json::from_str(&reply).map_err(|e| unreachable(e.to_string()))?;
    if v.get("t").and_then(Value::as_str) != Some("paired") {
        let err = v
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or("pairing rejected");
        return Err(DialFailure::Refused(err.to_string()));
    }
    let device_id = v
        .get("deviceId")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let token = v
        .get("token")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let slug = v
        .get("slug")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let host_name = v
        .get("hostName")
        .and_then(Value::as_str)
        .unwrap_or("Mac")
        .to_string();
    let host_id = v
        .get("hostId")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    if device_id.is_empty() || token.is_empty() || slug.len() != 8 {
        return Err(DialFailure::Refused(
            "host sent an incomplete pairing reply".into(),
        ));
    }
    on_paired(&mut ws, &v);
    let _ = ws.close(None);
    let _ = ws.flush();
    Ok((device_id, token, slug, host_name, host_id))
}

#[tauri::command]
pub async fn peer_remove(hub: State<'_, PeerClientHub>, slug: String) -> Result<Value, String> {
    // Tell the machine first, so it stops listing and trusting this Mac; a
    // moment lets the frame leave before the connection is torn down. One that
    // can't hear it now is told once it can be reached (removal.rs).
    let told = hub.send_to(&slug, json!({ "t": "forget" }).to_string());
    if told {
        let _ = tauri::async_runtime::spawn_blocking(|| std::thread::sleep(LAST_FRAME_GRACE)).await;
    }
    let tell = if told { Tell::Verify } else { Tell::Now };
    hub.drop_peer(&slug, PEER_REMOVED, tell)?;
    Ok(hub.peers_state())
}

/// Rename a paired machine. The alias is this Mac's own label for it — taken at
/// pairing from what the machine calls itself, and changed here — so a hostname
/// nobody chose need not be the name the sidebar lives with. It stays local:
/// peer.json is off the sync surface. Blank falls back to the address, the way an
/// entry that never had an alias already displays.
#[tauri::command]
pub async fn peer_set_alias(
    hub: State<'_, PeerClientHub>,
    slug: String,
    alias: String,
) -> Result<Value, String> {
    {
        let mut cfg = hub.inner.config.lock().unwrap();
        let entry = cfg
            .peers
            .iter_mut()
            .find(|p| p.slug == slug)
            .ok_or_else(|| "that peer is no longer configured".to_string())?;
        entry.alias = alias.trim().to_string();
        let snapshot = cfg.clone();
        drop(cfg);
        peer::save_config(&snapshot)?;
    }
    emit_state_changed(&hub);
    Ok(hub.peers_state())
}

#[tauri::command]
pub async fn peer_set_enabled(
    hub: State<'_, PeerClientHub>,
    slug: String,
    enabled: bool,
) -> Result<Value, String> {
    {
        let mut cfg = hub.inner.config.lock().unwrap();
        if let Some(p) = cfg.peers.iter_mut().find(|p| p.slug == slug) {
            p.enabled = enabled;
        }
        let snapshot = cfg.clone();
        drop(cfg);
        peer::save_config(&snapshot)?;
    }
    if enabled {
        hub.start_conn(&slug);
    } else {
        hub.stop_conn(&slug, PEER_TURNED_OFF);
    }
    emit_state_changed(&hub);
    Ok(hub.peers_state())
}

/// Dial a peer again now, without waiting out the backoff.
///
/// Retires the current connection first rather than starting a second thread on
/// the same one: a dial that is still blocked in a TCP timeout would otherwise
/// tear down the connection the retry just made when it finally gives up.
#[tauri::command]
pub async fn peer_reconnect(hub: State<'_, PeerClientHub>, slug: String) -> Result<Value, String> {
    hub.reconnect(&slug)?;
    Ok(hub.peers_state())
}

/// Forward a routed command to its peer and block on the reply (off the UI thread
/// via spawn_blocking, per the sync-commands-freeze-the-app convention).
#[tauri::command]
pub async fn peer_invoke(
    hub: State<'_, PeerClientHub>,
    slug: String,
    cmd: String,
    args: Value,
) -> Result<Value, String> {
    let hub = hub.inner().clone();
    tauri::async_runtime::spawn_blocking(move || hub.invoke_blocking(&slug, &cmd, args))
        .await
        .map_err(|e| e.to_string())?
}

/// Arm a phone pairing on one of this Mac's hosts and return that host's QR
/// payload (`code`, `url`, `svg`, `hosts`, `port`) for display here — the only
/// way to pair a phone with a machine that has no screen of its own. Off the UI
/// thread: it does blocking WS IO.
#[tauri::command]
pub async fn peer_remote_pair(
    hub: State<'_, PeerClientHub>,
    slug: String,
) -> Result<Value, String> {
    let hub = hub.inner().clone();
    tauri::async_runtime::spawn_blocking(move || hub.remote_pair_blocking(&slug))
        .await
        .map_err(|e| e.to_string())?
}

/// Compute the config-sync diff against a paired Mac: exchange portable digests
/// and return the items that differ (each with its newest-wins direction) plus
/// the last successful sync time. Off the UI thread — it does blocking WS IO.
#[tauri::command]
pub async fn peer_sync_status(
    hub: State<'_, PeerClientHub>,
    slug: String,
) -> Result<Value, String> {
    let hub = hub.inner().clone();
    tauri::async_runtime::spawn_blocking(move || hub.sync_status(&slug))
        .await
        .map_err(|e| e.to_string())?
}

/// Apply a previously-previewed config-sync plan both directions and record the
/// sync time. Each side that receives changes backs up its synced config first.
/// Items in `left_out` are neither copied, replaced nor removed on either side.
#[tauri::command]
pub async fn peer_sync_run(
    hub: State<'_, PeerClientHub>,
    slug: String,
    left_out: Vec<crate::syncpick::LeftOut>,
) -> Result<Value, String> {
    let hub = hub.inner().clone();
    tauri::async_runtime::spawn_blocking(move || hub.sync_run(&slug, &left_out))
        .await
        .map_err(|e| e.to_string())?
}

/// Track a terminal the frontend opened and subscribe to its host stream (seed +
/// live output). Attachment is remembered so a reconnect re-subscribes.
///
/// `resume` asks for only the bytes missed since this Mac last applied output —
/// pass it only when the emulator that was applying them is still on screen, which
/// nothing here can tell: this state lives in the app, not the webview, and a
/// reload leaves it holding offsets for panes that no longer exist. With
/// `resume: false` the offset is dropped first, so the host replays in full.
#[tauri::command]
pub fn peer_term_attach(
    hub: State<'_, PeerClientHub>,
    id: String,
    resume: bool,
) -> Result<(), String> {
    let (slug, raw) = parse_prefixed(&id).ok_or_else(|| "not a peer terminal id".to_string())?;
    let conn = hub
        .inner
        .conns
        .lock()
        .unwrap()
        .get(&slug)
        .cloned()
        .ok_or_else(|| PEER_UNKNOWN.to_string())?;
    conn.subscribe(&raw, resume);
    Ok(())
}

/// Forget a terminal the frontend closed: stop re-subscribing it on reconnect and
/// drop its offset, since its screen is gone and the next attach needs a full
/// reseed. Idempotent — detaching an unknown id or an unconnected peer is a no-op.
#[tauri::command]
pub fn peer_term_detach(hub: State<'_, PeerClientHub>, id: String) -> Result<(), String> {
    let Some((slug, raw)) = parse_prefixed(&id) else {
        return Ok(());
    };
    if let Some(conn) = hub.inner.conns.lock().unwrap().get(&slug).cloned() {
        conn.attached.lock().unwrap().remove(&raw);
        conn.ended.lock().unwrap().remove(&raw);
        conn.forget_offset(&raw);
        let _ = conn.send(json!({ "t": "unsub", "id": raw }).to_string());
    }
    Ok(())
}

fn control_frame(raw: &str, op: &str) -> String {
    json!({ "t": "ctl", "id": raw, "op": op }).to_string()
}

/// Pass a change in what this Mac's windows show of a host terminal on to the
/// host — `claim`, `present` or `unpresent` — so control there follows the Mac
/// in use rather than whichever one last subscribed. A no-op for local ids and
/// while the link is down; a reconnect re-reports from the local state.
pub(crate) fn forward_control(app: &AppHandle, id: &str, op: &str) {
    let Some((slug, raw)) = parse_prefixed(id) else {
        return;
    };
    let Some(hub) = app.try_state::<PeerClientHub>() else {
        return;
    };
    let conn = hub.inner.conns.lock().unwrap().get(&slug).cloned();
    if let Some(conn) = conn {
        let _ = conn.send(control_frame(&raw, op));
    }
}

/// This Mac's user-facing name, sent to the host at pairing so its device list is
/// readable. Reuses the host module's resolver.
fn local_name() -> String {
    peer::machine_name()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_machine_that_stays_away_tells_the_window_only_when_its_row_changes() {
        let refused: Shown = ("connection refused".into(), "");
        assert!(shows_change(false, false, None, &refused));
        assert!(!shows_change(false, false, Some(&refused), &refused));
        assert!(shows_change(
            false,
            false,
            Some(&refused),
            &("timed out".into(), "")
        ));
        assert!(shows_change(true, false, Some(&refused), &refused));
        assert!(shows_change(false, true, Some(&refused), &refused));
        let ssh: Shown = ("ssh exited with code 255".into(), "connecting");
        assert!(shows_change(
            false,
            false,
            Some(&ssh),
            &(ssh.0.clone(), "down")
        ));
    }

    #[test]
    fn sub_frame_carries_from_only_once_an_offset_is_known() {
        let conn = PeerConn::new("aabbccdd");
        let parse = |s: String| serde_json::from_str::<Value>(&s).unwrap();

        let fresh = parse(conn.sub_frame("web-3"));
        assert_eq!(fresh.get("t").and_then(Value::as_str), Some("sub"));
        assert_eq!(fresh.get("id").and_then(Value::as_str), Some("web-3"));
        assert!(fresh.get("from").is_none());

        conn.anchor_offset("web-3", Some(4096));
        let resumed = parse(conn.sub_frame("web-3"));
        assert_eq!(resumed.get("from").and_then(Value::as_u64), Some(4096));
        // Background tabs subscribe too, so subscribing never takes control.
        for frame in [&fresh, &resumed] {
            assert_eq!(frame.get("claim").and_then(Value::as_bool), Some(false));
        }

        // A host that reports no offset predates the resume contract: forget what we
        // had so the next sub asks for a full reseed rather than a stale resume.
        conn.anchor_offset("web-3", None);
        assert!(parse(conn.sub_frame("web-3")).get("from").is_none());
    }

    #[test]
    fn screen_reset_never_touches_input_side_modes() {
        // A soft reset would take bracketed paste, application cursor keys and
        // application keypad down with it in xterm.js. The remote program advertised
        // those once at startup and never will again, and this app reads bracketed
        // paste off the emulator to decide how to send what the user types.
        assert!(!SCREEN_RESET.contains("\x1b[!p"));
        assert!(!SCREEN_RESET.contains("\x1bc"));
        assert!(SCREEN_RESET.ends_with("\x1b[2J\x1b[3J\x1b[H"));
    }

    fn held_offset(conn: &PeerConn, id: &str) -> Option<u64> {
        conn.offsets.lock().unwrap().get(id).copied()
    }

    #[test]
    fn advance_offset_reads_a_chunks_position_against_what_was_applied() {
        // Contiguous: the chunk starts exactly where we stopped.
        assert_eq!(advance_offset(1000, 1010, 10), Some(1010));
        // Gap: the host dropped frames, so 1000..1005 never arrived.
        assert_eq!(advance_offset(1000, 1015, 10), None);
        // Overlap: bytes we already have, arriving again. Keep the furthest point.
        assert_eq!(advance_offset(1000, 1005, 10), Some(1005));
        assert_eq!(advance_offset(1000, 998, 10), Some(1000));
        // A first chunk on a stream still at zero is contiguous, not a gap.
        assert_eq!(advance_offset(0, 8, 8), Some(8));
    }

    #[test]
    fn extend_offset_forgets_the_position_once_bytes_are_lost() {
        let conn = PeerConn::new("aabbccdd");
        conn.anchor_offset("web-3", Some(100));

        conn.extend_offset("web-3", Some(105), "hello".as_bytes().len());
        assert_eq!(held_offset(&conn, "web-3"), Some(105));

        // Re-delivery of bytes already applied is not loss: stay resumable.
        conn.extend_offset("web-3", Some(103), "hel".as_bytes().len());
        assert_eq!(held_offset(&conn, "web-3"), Some(105));

        // Byte length, not char count: three chars but five bytes, so this chunk
        // starts at 105 and continues the stream.
        conn.extend_offset("web-3", Some(110), "a√b".as_bytes().len());
        assert_eq!(held_offset(&conn, "web-3"), Some(110));

        // A chunk starting past 110 means the bytes between were dropped.
        conn.extend_offset("web-3", Some(200), "gap".as_bytes().len());
        assert_eq!(held_offset(&conn, "web-3"), None);

        // And it stays forgotten: live output applied onto a screen with a hole in
        // it must not re-anchor a position to resume from. Only a replay may.
        conn.extend_offset("web-3", Some(210), "more".as_bytes().len());
        assert_eq!(held_offset(&conn, "web-3"), None);
        conn.anchor_offset("web-3", Some(210));
        assert_eq!(held_offset(&conn, "web-3"), Some(210));

        // A host that reports no offset can't be resumed from at all.
        conn.extend_offset("web-3", None, 4);
        assert_eq!(held_offset(&conn, "web-3"), None);
    }

    #[test]
    fn attaching_without_resume_drops_the_offset_before_subscribing() {
        let parse = |s: String| serde_json::from_str::<Value>(&s).unwrap();
        let conn = PeerConn::new("aabbccdd");
        let (tx, rx) = mpsc::sync_channel(4);
        *conn.out.lock().unwrap() = Some(tx);
        conn.anchor_offset("web-3", Some(4096));

        // The pane's screen survived, so only the missed bytes are wanted.
        conn.subscribe("web-3", true);
        let resumed = parse(rx.recv().unwrap());
        assert_eq!(resumed.get("from").and_then(Value::as_u64), Some(4096));
        assert!(conn.attached.lock().unwrap().contains("web-3"));

        // A reload built a blank emulator: the stored offset describes a screen that
        // no longer exists, so it goes before the sub asks for a full replay.
        conn.subscribe("web-3", false);
        let full = parse(rx.recv().unwrap());
        assert_eq!(full.get("id").and_then(Value::as_str), Some("web-3"));
        assert!(full.get("from").is_none());
        assert_eq!(held_offset(&conn, "web-3"), None);
    }

    fn live_conn() -> (PeerConn, mpsc::Receiver<String>) {
        let conn = PeerConn::new("aabbccdd");
        let (tx, rx) = mpsc::sync_channel(8);
        *conn.out.lock().unwrap() = Some(tx);
        conn.connected.store(true, Ordering::Relaxed);
        (conn, rx)
    }

    #[test]
    fn resubscribing_a_live_stream_never_asks_for_bytes_it_already_took() {
        let parse = |s: String| serde_json::from_str::<Value>(&s).unwrap();
        let (conn, rx) = live_conn();

        conn.subscribe("web-3", true);
        assert_eq!(
            parse(rx.recv().unwrap()).get("t").and_then(Value::as_str),
            Some("sub")
        );

        // The pane remounted (switched away from the project and back) while the
        // subscription stayed up. Everything since the offset already reached the
        // emulator live, so asking to resume would write it all a second time.
        conn.anchor_offset("web-3", Some(4096));
        conn.subscribe("web-3", true);
        assert!(rx.try_recv().is_err());
        assert_eq!(held_offset(&conn, "web-3"), Some(4096));

        // A blank emulator still asks, live subscription or not: only a reset seed
        // can put a screen on it, and it overwrites whatever the stream delivers.
        conn.subscribe("web-3", false);
        let reseed = parse(rx.recv().unwrap());
        assert_eq!(reseed.get("id").and_then(Value::as_str), Some("web-3"));
        assert!(reseed.get("from").is_none());
    }

    #[test]
    fn resubscribing_still_asks_whenever_the_stream_could_have_stopped() {
        let parse = |s: String| serde_json::from_str::<Value>(&s).unwrap();
        // What stop_conn/start_conn mints: a fresh PeerConn attached to nothing, so
        // the pane that was live on the retired connection is subscribed again.
        let (conn, rx) = live_conn();
        conn.subscribe("web-3", true);
        assert_eq!(
            parse(rx.recv().unwrap()).get("id").and_then(Value::as_str),
            Some("web-3")
        );

        // Attached, but the connection is down: the stream did stop, so re-attaching
        // asks to resume it rather than assuming the host is still sending.
        conn.anchor_offset("web-3", Some(64));
        conn.connected.store(false, Ordering::Relaxed);
        conn.subscribe("web-3", true);
        let resumed = parse(rx.recv().unwrap());
        assert_eq!(resumed.get("from").and_then(Value::as_u64), Some(64));
    }

    #[test]
    fn detected_loss_asks_the_host_to_rebuild_the_screen() {
        let parse = |s: String| serde_json::from_str::<Value>(&s).unwrap();
        let (conn, rx) = live_conn();
        conn.subscribe("web-3", true);
        let _ = rx.recv().unwrap();
        conn.anchor_offset("web-3", Some(100));

        // Output that continues the screen repairs nothing.
        conn.extend_offset("web-3", Some(105), 5);
        assert!(rx.try_recv().is_err());

        // A gap: the chunk still reaches the emulator, so the pane is left showing a
        // screen with a hole in it until the host replays from scratch.
        conn.extend_offset("web-3", Some(200), 3);
        let repair = parse(rx.recv().unwrap());
        assert_eq!(repair.get("t").and_then(Value::as_str), Some("sub"));
        assert_eq!(repair.get("id").and_then(Value::as_str), Some("web-3"));
        assert!(repair.get("from").is_none());
        assert_eq!(held_offset(&conn, "web-3"), None);

        // A host that reports no offsets predates the contract — there is no gap to
        // read and nothing it could replay differently.
        conn.anchor_offset("web-3", Some(300));
        conn.extend_offset("web-3", None, 4);
        assert!(rx.try_recv().is_err());
    }

    #[test]
    fn loss_repair_is_paced_so_a_losing_stream_cannot_resubscribe_in_a_loop() {
        let (conn, rx) = live_conn();
        conn.anchor_offset("web-3", Some(100));
        conn.extend_offset("web-3", Some(200), 3);
        assert!(rx.try_recv().is_ok());

        // Loss again right after the replay landed: a second full replay down a queue
        // that is already dropping frames is what caused this, so it waits.
        conn.anchor_offset("web-3", Some(300));
        conn.extend_offset("web-3", Some(400), 3);
        assert!(rx.try_recv().is_err());

        // Once the window has passed, a stream that loses bytes repairs again.
        conn.last_resync
            .lock()
            .unwrap()
            .insert("web-3".into(), Instant::now() - RESYNC_MIN_INTERVAL);
        conn.anchor_offset("web-3", Some(500));
        conn.extend_offset("web-3", Some(600), 3);
        assert!(rx.try_recv().is_ok());

        // A detach or an exit ends the stream: the next screen on that id repairs
        // itself immediately instead of inheriting the old one's pacing.
        conn.forget_offset("web-3");
        conn.anchor_offset("web-3", Some(700));
        conn.extend_offset("web-3", Some(800), 3);
        assert!(rx.try_recv().is_ok());
    }

    // A restarted host answers every stale id with an empty screen, so one that
    // stayed attached was wiped again on each reconnect, forever.
    #[test]
    fn an_ended_terminal_is_never_resubscribed() {
        let (conn, rx) = live_conn();
        let conn = Arc::new(conn);
        conn.subscribe("web-3", true);
        let _ = rx.recv().unwrap();
        conn.anchor_offset("web-3", Some(64));

        handle_frame(
            &conn,
            None,
            r#"{"t":"exit","id":"web-3","code":-1,"gone":true}"#,
        );
        assert!(!conn.attached.lock().unwrap().contains("web-3"));
        assert_eq!(held_offset(&conn, "web-3"), None);

        // The pane remounting over the screen that showed the ending asks nothing:
        // the host could only repeat it.
        conn.subscribe("web-3", true);
        assert!(rx.try_recv().is_err());
        assert!(conn.attached.lock().unwrap().is_empty());

        // A blank emulator has seen nothing, so it asks, and the answer settles it.
        conn.subscribe("web-3", false);
        let asked: Value = serde_json::from_str(&rx.recv().unwrap()).unwrap();
        assert_eq!(asked.get("id").and_then(Value::as_str), Some("web-3"));
        assert!(conn.attached.lock().unwrap().contains("web-3"));
    }

    #[test]
    fn a_gone_terminal_is_announced_before_its_exit() {
        let gone = exit_events(
            "aabbccdd",
            "web-3",
            &json!({ "t": "exit", "id": "web-3", "code": -1, "gone": true }),
        );
        assert_eq!(
            gone,
            vec![
                ("pty-gone-peer-aabbccdd-web-3".to_string(), Value::Null),
                ("pty-exit-peer-aabbccdd-web-3".to_string(), json!(-1)),
            ]
        );

        // A program that ended — or any host that predates `gone` — is just an exit.
        let ended = exit_events(
            "aabbccdd",
            "web-3",
            &json!({ "t": "exit", "id": "web-3", "code": 2 }),
        );
        assert_eq!(
            ended,
            vec![("pty-exit-peer-aabbccdd-web-3".to_string(), json!(2))]
        );
    }

    #[test]
    fn parse_prefixed_splits_slug_and_raw_id() {
        assert_eq!(
            parse_prefixed("peer-abcd1234-web-3"),
            Some(("abcd1234".to_string(), "web-3".to_string()))
        );
        // Raw ids can themselves contain dashes — only the first 8 chars are the slug.
        assert_eq!(
            parse_prefixed("peer-00ff00ff-My_app-12"),
            Some(("00ff00ff".to_string(), "My_app-12".to_string()))
        );
    }

    #[test]
    fn parse_prefixed_rejects_malformed() {
        assert_eq!(parse_prefixed("web-3"), None); // no peer- prefix
        assert_eq!(parse_prefixed("peer-abcd1234"), None); // no raw id
        assert_eq!(parse_prefixed("peer-abcd1234-"), None); // empty raw id
        assert_eq!(parse_prefixed("peer-zzzz1234-web"), None); // non-hex slug
        assert_eq!(parse_prefixed("peer-abc-web"), None); // slug too short
    }

    #[test]
    fn peers_state_reports_disconnected_for_unstarted_peer() {
        let cfg = Arc::new(Mutex::new(peer::PeerConfig {
            peers: vec![PeerEntry {
                slug: "aabbccdd".into(),
                alias: "Laptop".into(),
                host: "h".into(),
                port: 8766,
                enabled: true,
                ..Default::default()
            }],
            ..Default::default()
        }));
        let hub = PeerClientHub::new(cfg);
        let rows = hub.peers_state();
        let row = &rows.as_array().unwrap()[0];
        assert_eq!(row.get("slug").and_then(Value::as_str), Some("aabbccdd"));
        assert_eq!(row.get("connected").and_then(Value::as_bool), Some(false));
        assert_eq!(row.get("enabled").and_then(Value::as_bool), Some(true));
        // Unknown, not false: the UI reads a Linux peer that hasn't said as a host.
        assert_eq!(row.get("headless"), Some(&Value::Null));
    }

    fn reported(platform: &str, headless: Option<bool>) -> Value {
        let mut ready = json!({ "t": "ready", "hostPlatform": platform, "hostVersion": "1.0.0" });
        if let Some(h) = headless {
            ready["hostHeadless"] = json!(h);
        }
        ready
    }

    #[test]
    fn a_host_report_records_whether_anyone_is_at_the_machine() {
        let mut p = PeerEntry::default();
        assert!(apply_host_report(&mut p, &reported("linux", Some(false))));
        assert_eq!((p.platform.as_str(), p.headless), ("linux", Some(false)));
        assert!(
            !apply_host_report(&mut p, &reported("linux", Some(false))),
            "the same report again changes nothing"
        );
        assert!(apply_host_report(&mut p, &reported("linux", Some(true))));
        assert_eq!(p.headless, Some(true));
    }

    #[test]
    fn an_ipv6_address_makes_a_url_that_parses() {
        assert_eq!(ws_url("192.168.1.40", 8766), "ws://192.168.1.40:8766/");
        for (host, url) in [
            ("::1", "ws://[::1]:8766/"),
            ("fe80::1%en0", "ws://[fe80::1]:8766/"),
        ] {
            assert_eq!(ws_url(host, 8766), url);
            assert!(url.parse::<tungstenite::http::Uri>().is_ok(), "{url}");
        }
    }

    #[test]
    fn a_host_report_keeps_the_time_zone_its_automations_follow() {
        let mut p = PeerEntry::default();
        let mut ready = reported("linux", Some(true));
        apply_host_report(&mut p, &ready);
        assert_eq!(p.time_zone, None, "a build that predates it says nothing");
        ready["hostTimeZone"] = json!({ "name": "America/New_York", "offset": -240 });
        assert!(apply_host_report(&mut p, &ready));
        assert!(!apply_host_report(&mut p, &ready));
        ready["hostTimeZone"]["offset"] = json!(-300);
        assert!(apply_host_report(&mut p, &ready), "its clocks went back");
        let zone = p.time_zone.unwrap();
        assert_eq!((zone.name.as_str(), zone.offset), ("America/New_York", -300));
    }

    // A build that predates the field is a host if it runs Linux at all, so its
    // silence has to clear a stale "desktop" rather than keep it.
    #[test]
    fn pairing_a_machine_again_supersedes_its_older_entries() {
        let entry = |slug: &str, host_id: &str| PeerEntry {
            slug: slug.into(),
            host_id: host_id.into(),
            ..Default::default()
        };
        let peers = [
            entry("aaaaaaaa", "mac-a"),
            entry("bbbbbbbb", "mac-b"),
            entry("cccccccc", "mac-a"),
            entry("aaaaaaaa", "mac-a"),
        ];
        assert_eq!(superseded(&peers, "aaaaaaaa"), [0, 2]);
        assert_eq!(superseded(&peers, "bbbbbbbb"), Vec::<usize>::new());
        let unknown = [entry("dddddddd", ""), entry("eeeeeeee", "")];
        assert_eq!(superseded(&unknown, "eeeeeeee"), Vec::<usize>::new());
        assert_eq!(superseded(&peers, "ffffffff"), Vec::<usize>::new());
    }

    #[test]
    fn a_machine_that_lost_its_pairings_replaces_its_old_entry_and_keeps_its_name() {
        let entry = |slug: &str, host_id: &str, alias: &str, fp: Option<&str>| PeerEntry {
            slug: slug.into(),
            host_id: host_id.into(),
            alias: alias.into(),
            tls_fp: fp.map(Into::into),
            ..Default::default()
        };
        let old = entry("aaaaaaaa", "before", "Studio", Some("fp-1"));
        let other = entry("bbbbbbbb", "other", "Air", Some("fp-2"));
        let hub = PeerClientHub::default();
        hub.inner.config.lock().unwrap().peers = vec![old.clone(), other.clone()];
        assert_eq!(hub.kept_alias("after", Some("fp-1")).as_deref(), Some("Studio"));
        assert_eq!(hub.kept_alias("after", None), None);
        assert_eq!(hub.kept_alias("", None), None);
        let peers = [old, other, entry("cccccccc", "after", "Studio", Some("fp-1"))];
        assert_eq!(superseded(&peers, "cccccccc"), [0]);
        let unpinned = [entry("dddddddd", "x", "", None), entry("eeeeeeee", "y", "", None)];
        assert_eq!(superseded(&unpinned, "eeeeeeee"), Vec::<usize>::new());
    }

    #[test]
    fn a_host_report_keeps_the_addresses_worth_dialling() {
        let mut p = PeerEntry {
            host: "192.168.0.80".into(),
            ..Default::default()
        };
        let ready = json!({
            "t": "ready",
            "hostAddrs": ["192.168.0.80", "100.107.232.39", "127.0.0.1", "", "100.107.232.39", "::1"],
        });
        assert!(apply_host_report(&mut p, &ready));
        assert_eq!(p.addrs, ["100.107.232.39"]);
        assert!(
            !apply_host_report(&mut p, &ready),
            "nothing new, nothing saved"
        );
    }

    #[test]
    fn a_host_that_reports_no_addresses_keeps_the_ones_from_pairing() {
        let mut p = PeerEntry {
            host: "192.168.0.80".into(),
            addrs: vec!["100.107.232.39".into()],
            ..Default::default()
        };
        assert!(!apply_host_report(&mut p, &json!({ "t": "ready" })));
        assert_eq!(p.addrs, ["100.107.232.39"]);
        // One that does report them is believed, even when it has none to add.
        assert!(apply_host_report(
            &mut p,
            &json!({ "t": "ready", "hostAddrs": ["192.168.0.80"] })
        ));
        assert!(p.addrs.is_empty());
    }

    #[test]
    fn how_to_wake_a_host_is_kept_while_it_names_no_network() {
        let card = json!({ "mac": "a4:83:e7:0b:1c:ff", "ip": "192.168.0.80", "broadcast": "192.168.0.255" });
        let mut p = PeerEntry::default();
        let ready = json!({ "t": "ready", "wake": [card, { "mac": "nonsense" }] });
        assert!(apply_host_report(&mut p, &ready));
        assert_eq!(p.wake, [card.clone()]);
        assert!(!apply_host_report(&mut p, &ready), "nothing new to save");
        assert!(!apply_host_report(&mut p, &json!({ "t": "ready" })));
        assert_eq!(p.wake, [card]);
    }

    #[test]
    fn dials_the_address_that_answered_last_then_the_paired_one_then_the_rest() {
        let p = PeerEntry {
            host: "192.168.0.80".into(),
            addrs: vec!["100.107.232.39".into(), "10.0.0.4".into()],
            ..Default::default()
        };
        assert_eq!(
            dial_order(&p, None),
            ["192.168.0.80", "100.107.232.39", "10.0.0.4"]
        );
        assert_eq!(
            dial_order(&p, Some("100.107.232.39")),
            ["100.107.232.39", "192.168.0.80", "10.0.0.4"]
        );
        // An address the host no longer reports isn't dialled for remembering it.
        assert_eq!(
            dial_order(&p, Some("172.16.0.9")),
            ["192.168.0.80", "100.107.232.39", "10.0.0.4"]
        );
    }

    #[test]
    fn falls_back_to_the_next_address_with_a_short_cap_on_all_but_the_last() {
        let hosts = ["192.168.0.80".to_string(), "100.107.232.39".to_string()];
        let mut caps = Vec::new();
        let (v, host) = dial_first(&hosts, |h, cap| {
            caps.push(cap);
            if h == "100.107.232.39" {
                Ok("session")
            } else {
                Err(format!("unreachable {h}"))
            }
        })
        .unwrap();
        assert_eq!((v, host.as_str()), ("session", "100.107.232.39"));
        assert_eq!(caps, [Some(CONNECT_TIMEOUT), None]);

        let lone = ["192.168.0.80".to_string()];
        let err = dial_first(&lone, |_, cap| {
            assert_eq!(cap, None, "a lone address keeps the OS default");
            Err::<(), _>("unreachable".to_string())
        })
        .unwrap_err();
        assert_eq!(err, "unreachable");

        let err = dial_first(&hosts, |h, _| Err::<(), _>(format!("unreachable {h}"))).unwrap_err();
        assert_eq!(
            err, "unreachable 192.168.0.80",
            "the first address's error is reported"
        );
    }

    #[test]
    fn a_host_too_old_to_report_headless_reads_as_unknown() {
        let mut p = PeerEntry {
            platform: "linux".into(),
            headless: Some(false),
            ..Default::default()
        };
        assert!(apply_host_report(&mut p, &reported("linux", None)));
        assert_eq!(p.headless, None);
        assert!(manages_host_install(&p));
    }

    #[test]
    fn a_linux_or_windows_desktop_is_never_installed_over_ssh() {
        let entry = |platform: &str, headless: Option<bool>| PeerEntry {
            platform: platform.into(),
            headless,
            ..Default::default()
        };
        assert!(manages_host_install(&entry("linux", Some(true))));
        assert!(manages_host_install(&entry("linux", None)));
        // An SSH-reached peer that hasn't connected yet: what it always was.
        assert!(manages_host_install(&entry("", None)));
        assert!(!manages_host_install(&entry("linux", Some(false))));
        assert!(!manages_host_install(&entry("windows", Some(false))));
        assert!(!manages_host_install(&entry("windows", None)));
        // A Mac reached over SSH is offered what it always was.
        assert!(manages_host_install(&entry("macos", Some(false))));
        assert!(manages_host_install(&entry("macos", None)));
    }

    #[test]
    fn a_desktop_refusal_names_the_machine() {
        let mut p = PeerEntry {
            alias: "Workstation".into(),
            ..Default::default()
        };
        let err = desktop_peer_refusal(&p, "update it");
        assert!(err.contains("Workstation"), "{err}");
        assert!(err.contains("update it on that machine"), "{err}");
        p.alias = " ".into();
        p.ssh.host = "box.example".into();
        p.ssh.user = "me".into();
        assert!(desktop_peer_refusal(&p, "update it").contains("me@box.example"));
    }

    #[test]
    fn invoke_on_unknown_peer_errors() {
        let hub = PeerClientHub::default();
        assert!(hub
            .invoke_blocking("nope", "list_projects", json!({}))
            .is_err());
    }

    #[test]
    fn push_bases_recorded_only_when_host_applied_all_cleanly() {
        // Clean response: every sent item applied, no errors -> record the bases.
        assert!(push_fully_applied(3, 3, 0));
        // Host reported an error on some item -> skip all push bases.
        assert!(!push_fully_applied(3, 3, 1));
        // Fewer applied than sent (host dropped one) -> skip all.
        assert!(!push_fully_applied(3, 2, 0));
        assert!(!push_fully_applied(3, 0, 0));
        // Nothing sent (guarded out in practice): vacuously true, commit is a no-op.
        assert!(push_fully_applied(0, 0, 0));
    }

    #[test]
    fn parse_run_report_reads_the_sync_run_shape() {
        // The exact JSON sync_run returns: conflicts carried alongside counts/errors.
        let v = json!({
            "applied": 2,
            "pushed": 1,
            "errors": ["web: boom"],
            "conflicts": [
                { "kind": "project", "name": "api", "direction": "toLocal", "localMtime": 1, "remoteMtime": 2, "conflict": true, "deleted": false },
            ],
            "backupPath": "/x",
        });
        let r = parse_run_report(&v);
        assert_eq!(r.applied, 2);
        assert_eq!(r.pushed, 1);
        assert_eq!(r.errors, vec!["web: boom".to_string()]);
        assert_eq!(r.conflicts.len(), 1);
        assert_eq!(
            (r.conflicts[0].name.as_str(), r.conflicts[0].direction.as_str()),
            ("api", "toLocal")
        );
        assert_eq!(r.backup_path, "/x");
        // A clean run: counts zero, no errors, empty conflicts.
        let clean = json!({ "applied": 0, "pushed": 0, "errors": [], "conflicts": [] });
        let r2 = parse_run_report(&clean);
        assert!(r2.errors.is_empty());
        assert!(r2.conflicts.is_empty());
        // Missing fields (defensive) default to zero/empty.
        let empty = parse_run_report(&json!({}));
        assert_eq!((empty.applied, empty.pushed), (0, 0));
        assert!(empty.errors.is_empty() && empty.conflicts.is_empty());
    }

    #[test]
    fn pin_after_auth_only_pins_a_captured_leaf_on_an_unpinned_tls_connect() {
        // Already pinned: keep it, whatever the transport reported.
        assert_eq!(pin_after_auth(Some("aa"), true, Some("bb")), None);
        assert_eq!(pin_after_auth(Some("aa"), false, None), None);
        // Unpinned over TLS: pin the captured leaf (the host proved the token first).
        assert_eq!(
            pin_after_auth(None, true, Some("cc")),
            Some("cc".to_string())
        );
        // Unpinned over TLS but nothing captured (defensive): nothing to pin.
        assert_eq!(pin_after_auth(None, true, None), None);
        // Unpinned over plaintext fallback: never pin, even if a leaf leaked through.
        assert_eq!(pin_after_auth(None, false, None), None);
        assert_eq!(pin_after_auth(None, false, Some("dd")), None);
    }

    fn paired(host_name: &str) -> Result<(String, String, String, String, String), DialFailure> {
        Ok((
            "dev".into(),
            "tok".into(),
            "abcd1234".into(),
            host_name.into(),
            "host-id".into(),
        ))
    }

    #[test]
    fn first_successful_picks_earliest_working_host() {
        let hosts = vec![
            "10.0.0.1".to_string(),
            "10.0.0.2".to_string(),
            "10.0.0.3".to_string(),
        ];
        // The first two are dead; the third pairs — so it wins, and its address is
        // the one persisted.
        let (host, _, _, slug, name, host_id) = first_successful(&hosts, |h| {
            if h == "10.0.0.3" {
                paired("Studio")
            } else {
                Err(DialFailure::Unreachable(format!("dead {h}")))
            }
        })
        .unwrap();
        assert_eq!(host, "10.0.0.3");
        assert_eq!(slug, "abcd1234");
        assert_eq!(name, "Studio"); // hostName passthrough drives the auto-alias
        assert_eq!(host_id, "host-id");
    }

    #[test]
    fn first_successful_prefers_the_first_when_several_work() {
        let hosts = vec!["a".to_string(), "b".to_string()];
        let (host, ..) = first_successful(&hosts, |_| paired("Host")).unwrap();
        assert_eq!(host, "a");
    }

    #[test]
    fn first_successful_all_fail_surfaces_last_error() {
        let hosts = vec!["a".to_string(), "b".to_string()];
        let err = first_successful(&hosts, |h| {
            Err::<(String, String, String, String, String), _>(DialFailure::Unreachable(format!(
                "refused {h}"
            )))
        })
        .unwrap_err();
        assert!(err.contains("refused b"), "last failure surfaced: {err}");
    }

    // A machine that answered and said no isn't one to keep dialing, nor one that
    // "couldn't be reached".
    #[test]
    fn first_successful_stops_at_a_machine_that_refuses() {
        let hosts = vec!["a".to_string(), "b".to_string()];
        let mut dialed = Vec::new();
        let err = first_successful(&hosts, |h| {
            dialed.push(h.to_string());
            Err::<(String, String, String, String, String), _>(DialFailure::Refused(
                "pairing rejected".into(),
            ))
        })
        .unwrap_err();
        assert_eq!(dialed, ["a"]);
        assert!(!err.contains("could not reach"), "{err}");
        assert!(err.contains("invite didn't work"), "{err}");
        assert!(err.contains("mistyped"), "{err}");
    }

    #[test]
    fn first_successful_empty_list_errors() {
        let err = first_successful(&[], |_| paired("x")).unwrap_err();
        assert!(err.contains("no candidate addresses"), "{err}");
    }

    // Only a refused certificate is an identity problem. Everything else the
    // handshake can hit is the connection dying, and reporting that as a bad pin
    // sends people to re-pair a machine whose peer port simply isn't up.
    #[test]
    fn only_a_refused_certificate_reads_as_an_identity_failure() {
        let refused = io::Error::new(
            io::ErrorKind::InvalidData,
            rustls::Error::InvalidCertificate(
                rustls::CertificateError::ApplicationVerificationFailure,
            ),
        );
        assert_eq!(
            handshake_error(&refused, IDENTITY_UNVERIFIED),
            IDENTITY_UNVERIFIED
        );

        for kind in [
            io::ErrorKind::UnexpectedEof,
            io::ErrorKind::ConnectionReset,
            io::ErrorKind::ConnectionAborted,
            io::ErrorKind::BrokenPipe,
        ] {
            let e = handshake_error(&io::Error::from(kind), IDENTITY_UNVERIFIED);
            assert_eq!(e, HANDSHAKE_HUNG_UP, "{kind:?}");
        }
        for kind in [io::ErrorKind::WouldBlock, io::ErrorKind::TimedOut] {
            let e = handshake_error(&io::Error::from(kind), IDENTITY_UNVERIFIED);
            assert_eq!(e, HANDSHAKE_SILENT, "{kind:?}");
            let e = handshake_error(&io::Error::from(kind), IDENTITY_CHANGED);
            assert_eq!(e, PAIRED_SILENT, "{kind:?}");
        }
        // A TLS-level failure that isn't about the certificate is neither: say what
        // happened rather than picking one of the two wrong answers.
        let other = io::Error::new(
            io::ErrorKind::InvalidData,
            rustls::Error::AlertReceived(rustls::AlertDescription::HandshakeFailure),
        );
        let e = handshake_error(&other, IDENTITY_UNVERIFIED);
        assert!(e.contains("could not open a secure connection"), "{e}");
    }

    // The bug this guards: over an SSH forward ssh accepts locally even when
    // nothing answers on the far end, so a host whose peer port never came up
    // reached the user as "couldn't verify that machine's identity".
    #[test]
    fn a_port_that_accepts_and_hangs_up_is_not_an_identity_failure() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let server = std::thread::spawn(move || {
            if let Ok((stream, _)) = listener.accept() {
                drop(stream); // exactly what ssh does when the remote port refuses
            }
        });
        let err = dial_pinned(
            "127.0.0.1",
            port,
            &"ab".repeat(32),
            Some(Duration::from_secs(3)),
            IDENTITY_UNVERIFIED,
        )
        .err()
        .expect("a dial into a hung-up port must fail");
        assert_eq!(err, HANDSHAKE_HUNG_UP, "{err}");
        server.join().unwrap();
    }
}
