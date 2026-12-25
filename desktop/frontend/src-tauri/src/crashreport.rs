// Crash reports to Sentry, sent from every machine whose owner hasn't turned
// them off (Settings › General › Privacy). A build without LPM_SENTRY_DSN has
// none of it.
//
// Consent is read from settings.json at the moment something would be sent, so
// turning it off stops this process, the session daemon and a headless host
// alike, with nothing to restart.

use crate::config;
use regex::{Captures, Regex};
use sentry::integrations::backtrace::ProcessStacktraceIntegration;
use sentry::integrations::contexts::ContextIntegration;
use sentry::integrations::panic::PanicIntegration;
use sentry::protocol::{Event, Stacktrace};
use sentry::transports::DefaultTransportFactory;
use sentry::types::Dsn;
use sentry::{ClientOptions, Envelope, Transport, TransportFactory, TransportOptions};
use serde::Serialize;
use serde_json::Value;
use std::borrow::Cow;
use std::panic::PanicHookInfo;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, LazyLock};
use std::time::Duration;

/// The settings.json switch. Per machine (syncsurface.rs): turning reports off
/// on one computer leaves the others as they are.
pub(crate) const CONSENT_KEY: &str = "crashReports";

type Consent = Arc<dyn Fn() -> bool + Send + Sync>;

fn dsn() -> Option<&'static str> {
    option_env!("LPM_SENTRY_DSN")
        .map(str::trim)
        .filter(|dsn| !dsn.is_empty())
}

fn consented() -> bool {
    allows(&config::load_settings())
}

fn allows(settings: &Value) -> bool {
    settings.get(CONSENT_KEY) != Some(&Value::Bool(false))
}

fn release() -> String {
    format!("lpm-desktop@{}", crate::commands_real::get_version())
}

fn environment() -> &'static str {
    if crate::commands_real::get_version() == "dev" {
        "development"
    } else {
        "production"
    }
}

/// Start reporting this process's panics. Hold the guard for the life of the
/// process: dropping it sends what is still queued.
pub fn init(process: &'static str) -> Option<sentry::ClientInitGuard> {
    let dsn = dsn()?.parse::<Dsn>().ok()?;
    let guard = sentry::init(options(
        dsn,
        Arc::new(consented),
        Arc::new(DefaultTransportFactory),
    ));
    sentry::configure_scope(|scope| {
        scope.set_tag("process", process);
        scope.set_tag("arch", std::env::consts::ARCH);
        scope.set_tag("headless", crate::sys::headless());
    });
    Some(guard)
}

fn options(dsn: Dsn, consent: Consent, transport: Arc<dyn TransportFactory>) -> ClientOptions {
    let mut options = ClientOptions::new();
    options.dsn = Some(dsn);
    options.release = Some(release().into());
    options.environment = Some(environment().into());
    options.default_integrations = false;
    options.integrations = vec![
        // The OS and the compiler; what model of computer it is stays here.
        Arc::new(ContextIntegration::new().add_device(false)),
        Arc::new(PanicIntegration::new().add_extractor(panic_event)),
        Arc::new(ProcessStacktraceIntegration),
    ];
    // Consent is not asked here: an event dropped at this point is counted, and
    // the count is sent along with the next report.
    options.before_send = Some(Arc::new(|event| Some(scrub(event))));
    options.transport = Some(Arc::new(ConsentGated { consent, transport }));
    options
}

// Release builds are stripped, so the stack is addresses that differ from one
// build to the next. Where the panic was raised is what names it and what
// groups it with the others like it.
fn panic_event(info: &PanicHookInfo<'_>) -> Option<Event<'static>> {
    let mut event = PanicIntegration::new().event_from_panic_info(info);
    if let Some(location) = info.location() {
        let location = format!("{}:{}", location.file(), location.line());
        event.fingerprint = Cow::Owned(vec!["panic".into(), location.clone().into()]);
        event.tags.insert("panic.location".into(), location);
    }
    Some(event)
}

/// The one way out: an envelope goes on only while the owner agrees, and the
/// connection behind it is not opened before the first one that does.
struct ConsentGated {
    consent: Consent,
    transport: Arc<dyn TransportFactory>,
}

impl TransportFactory for ConsentGated {
    fn create_transport_with_options(&self, options: TransportOptions) -> Arc<dyn Transport> {
        let factory = self.transport.clone();
        Arc::new(ConsentGate {
            consent: self.consent.clone(),
            opened: AtomicBool::new(false),
            transport: LazyLock::new(Box::new(move || {
                factory.create_transport_with_options(options)
            })),
        })
    }
}

type Opener = Box<dyn FnOnce() -> Arc<dyn Transport> + Send>;

struct ConsentGate {
    consent: Consent,
    opened: AtomicBool,
    transport: LazyLock<Arc<dyn Transport>, Opener>,
}

impl Transport for ConsentGate {
    fn send_envelope(&self, envelope: Envelope) {
        if (self.consent)() {
            self.opened.store(true, Ordering::Release);
            self.transport.send_envelope(envelope);
        }
    }

    fn flush(&self, timeout: Duration) -> bool {
        !self.opened.load(Ordering::Acquire) || self.transport.flush(timeout)
    }

    fn shutdown(&self, timeout: Duration) -> bool {
        !self.opened.load(Ordering::Acquire) || self.transport.shutdown(timeout)
    }
}

fn scrub(mut event: Event<'static>) -> Event<'static> {
    event.server_name = None;
    event.message = event.message.as_deref().map(redact);
    for exception in &mut event.exception.values {
        exception.value = exception.value.as_deref().map(redact);
        scrub_frames(exception.stacktrace.as_mut());
    }
    scrub_frames(event.stacktrace.as_mut());
    for thread in &mut event.threads.values {
        scrub_frames(thread.stacktrace.as_mut());
    }
    for value in event.tags.values_mut() {
        *value = redact(value);
    }
    event
}

fn scrub_frames(stacktrace: Option<&mut Stacktrace>) {
    for frame in stacktrace.into_iter().flat_map(|s| &mut s.frames) {
        frame.abs_path = frame.abs_path.as_deref().map(redact);
        frame.filename = frame.filename.as_deref().map(redact);
    }
}

static OWN_HOME: LazyLock<Option<String>> = LazyLock::new(|| {
    dirs::home_dir()
        .map(|home| home.to_string_lossy().into_owned())
        .filter(|home| home.len() > 1)
});
static HOME_DIR: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"(?i)(?:/Users/|/home/|\b[a-z]:[\\/]+Users[\\/]+)[^/\\\s:"'\x60]+"#).unwrap()
});

// The same paths diagnostics.ts shortens: (root)(separator)(first folder) or
// (root)(separator)(only part), where a folder name can hold single spaces.
const PATH_PART: &str = r#"[^\s/\\"'\x60:]+"#;
fn path_pattern(root: &str) -> Regex {
    let name = format!("{PATH_PART}(?: {PATH_PART})*");
    Regex::new(&format!(
        r"{root}([\\/]+)(?:({name})[\\/]+(?:{name}[\\/]+)*(?:{PATH_PART})?|({PATH_PART}))"
    ))
    .unwrap()
}
static URL_LOGIN: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)\b([a-z][a-z0-9+.-]*://)[^\s/@]+@").unwrap());
static HOME_PATH: LazyLock<Regex> = LazyLock::new(|| path_pattern("(~)"));
static DRIVE_PATH: LazyLock<Regex> = LazyLock::new(|| path_pattern(r"(?i)\b([a-z]:)"));
static MOUNT_PATH: LazyLock<Regex> = LazyLock::new(|| path_pattern(r"\B(/(?:Volumes|mnt|media))"));
static TOOLCHAIN_FOLDER: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)^\.(?:cargo|rustup)$").unwrap());
static APP_FOLDER: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)^(?:\..+|appdata|library)$").unwrap());
static SYSTEM_FOLDER: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)^(?:program files(?: \(x86\))?|programdata|windows)$").unwrap()
});
static BEARER: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)\b(Bearer\s+)[A-Za-z0-9._~+/=-]+").unwrap());
static SECRET: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(concat!(
        r"(?i)(^|[^a-z0-9])((?:authorization|api[_-]?key|password|passphrase|private[_-]?key|secret|token)",
        r#"(?:[_-][a-z0-9]+)*\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)"#,
    ))
    .unwrap()
});

/// Whose machine this is, the folders on it and anything shaped like a
/// credential stay here. The frontend's `redactDiagnosticString` follows the
/// same rules, and both are held to the examples in src/redaction.vectors.json.
fn redact(text: &str) -> String {
    hide_credentials(&shorten_paths(&home_as_tilde(text)))
}

/// Text for the owner's own eyes on a screen others may see: paths stay whole
/// under `~`.
pub(crate) fn hide_private(text: &str) -> String {
    hide_credentials(&home_as_tilde(text))
}

fn home_as_tilde(text: &str) -> String {
    let text = match OWN_HOME.as_deref() {
        Some(home) => Cow::Owned(text.replace(home, "~")),
        None => Cow::Borrowed(text),
    };
    HOME_DIR.replace_all(&text, "~").into_owned()
}

/// The sign-in inside a URL ("https://name:token@host"), as git repeats a remote's
/// address, replaced by `with`.
pub(crate) fn hide_url_login(text: &str, with: &str) -> String {
    URL_LOGIN
        .replace_all(text, |caps: &Captures| format!("{}{with}", &caps[1]))
        .into_owned()
}

pub(crate) fn hide_credentials(text: &str) -> String {
    let text = BEARER.replace_all(text, "${1}[REDACTED]");
    SECRET.replace_all(&text, "${1}${2}[REDACTED]").into_owned()
}

/// The folders and files in a path are the owner's projects, so a path keeps
/// only its root, and under the home folder the app folder it's in. Rust
/// dependency sources stay whole: a panic in one names the crate.
fn shorten_paths(text: &str) -> String {
    fn first<'h>(caps: &Captures<'h>) -> (Option<&'h str>, &'h str) {
        let folder = caps.get(3).map(|m| m.as_str());
        let file = caps.get(4).map(|m| m.as_str());
        (folder, folder.or(file).unwrap_or_default())
    }
    let text = HOME_PATH.replace_all(text, |caps: &Captures| {
        let (root, sep) = (&caps[1], &caps[2]);
        match first(caps) {
            (_, name) if TOOLCHAIN_FOLDER.is_match(name) => caps[0].to_string(),
            (_, name) if !APP_FOLDER.is_match(name) => format!("{root}{sep}…"),
            (Some(folder), _) => format!("{root}{sep}{folder}{sep}…"),
            (None, _) => caps[0].to_string(),
        }
    });
    let text = DRIVE_PATH.replace_all(&text, |caps: &Captures| {
        if SYSTEM_FOLDER.is_match(first(caps).1) {
            caps[0].to_string()
        } else {
            format!("{}{}…", &caps[1], &caps[2])
        }
    });
    MOUNT_PATH
        .replace_all(&text, |caps: &Captures| {
            format!("{}{}…", &caps[1], &caps[2])
        })
        .into_owned()
}

#[derive(Serialize)]
pub struct CrashReportConfig {
    dsn: &'static str,
    release: String,
    environment: &'static str,
}

/// What the webview needs to report its own errors the same way, or nothing in
/// a build that reports none.
#[tauri::command]
pub fn crash_report_config() -> Option<CrashReportConfig> {
    Some(CrashReportConfig {
        dsn: dsn()?,
        release: release(),
        environment: environment(),
    })
}

/// Whether this machine's owner has reports switched on, read now. The webview
/// asks before each send, so every window answers to the one settings file.
#[tauri::command]
pub fn crash_reports_allowed() -> bool {
    consented()
}

#[cfg(test)]
#[path = "crashreport_tests.rs"]
mod tests;
