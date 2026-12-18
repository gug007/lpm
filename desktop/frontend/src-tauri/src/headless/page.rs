//! The main window's page on a headless host: the app's own frontend, run in
//! Node over a DOM with no display (desktop/frontend/src/headless). One JSON
//! object a line each way: down its stdin go the scripts Tauri evaluates in a
//! page and the answers to its requests; up its stdout come its IPC messages,
//! its requests to the app's URL schemes and word that it has loaded. A page
//! that ends is started again, as webprocess.rs brings back a desktop's.
use std::borrow::Cow;
use std::collections::HashMap;
use std::io::{BufRead, BufReader, BufWriter, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, ChildStdout, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::{Arc, Mutex, Weak};
use std::time::Instant;

use base64::Engine as _;
use serde_json::{json, Value};

use crate::webprocess::Reloads;

pub(crate) type Responder = Box<dyn FnOnce(http::Response<Cow<'static, [u8]>>) + Send>;

/// What a page asks of the webview that holds it.
pub(crate) trait PageHooks: Send + Sync {
    fn ipc(self: Arc<Self>, page: Arc<Page>, url: String, body: String);
    fn fetch(self: Arc<Self>, request: http::Request<Vec<u8>>, respond: Responder);
    fn loading(self: Arc<Self>, url: &str, finished: bool);
}

pub(crate) struct Page {
    label: String,
    url: Mutex<String>,
    init: Value,
    hooks: Arc<dyn PageHooks>,
    lines: Mutex<Option<Sender<String>>>,
    child: Mutex<Option<Child>>,
    run: AtomicU64,
    stopped: AtomicBool,
    reloads: Mutex<Reloads>,
    evals: Mutex<HashMap<u64, Box<dyn Fn(String) + Send>>>,
    next_eval: AtomicU64,
    weak: Weak<Page>,
}

impl std::fmt::Debug for Page {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Page").finish()
    }
}

impl Page {
    pub(crate) fn start(
        label: &str,
        url: String,
        scripts: Vec<String>,
        size: (f64, f64),
        hooks: Arc<dyn PageHooks>,
    ) -> Arc<Page> {
        let page = Arc::new_cyclic(|weak| Page {
            label: label.to_string(),
            url: Mutex::new(url),
            init: json!({
                "label": label,
                "scripts": scripts,
                "width": size.0,
                "height": size.1,
                "storage": crate::config::lpm_dir().join("page").join("local-storage.json"),
            }),
            hooks,
            lines: Mutex::new(None),
            child: Mutex::new(None),
            run: AtomicU64::new(0),
            stopped: AtomicBool::new(false),
            reloads: Mutex::new(Reloads::default()),
            evals: Mutex::new(HashMap::new()),
            next_eval: AtomicU64::new(1),
            weak: weak.clone(),
        });
        page.load();
        page
    }

    pub(crate) fn url(&self) -> String {
        self.url.lock().unwrap().clone()
    }

    pub(crate) fn eval(&self, script: String) {
        self.send(json!({ "eval": script }));
    }

    pub(crate) fn eval_with_callback(&self, script: String, callback: Box<dyn Fn(String) + Send>) {
        let id = self.next_eval.fetch_add(1, Ordering::Relaxed);
        self.evals.lock().unwrap().insert(id, callback);
        self.send(json!({ "eval": script, "id": id }));
    }

    pub(crate) fn navigate(&self, url: String) {
        *self.url.lock().unwrap() = url;
        self.reload();
    }

    /// Ends the running page and starts it over, as a reload does.
    pub(crate) fn reload(&self) {
        if self.stopped.load(Ordering::SeqCst) {
            return;
        }
        self.end();
        self.load();
    }

    pub(crate) fn stop(&self) {
        self.stopped.store(true, Ordering::SeqCst);
        self.end();
    }

    fn send(&self, line: Value) {
        let line = line.to_string();
        if let Some(lines) = self.lines.lock().unwrap().as_ref() {
            let _ = lines.send(line);
        }
    }

    fn end(&self) {
        self.run.fetch_add(1, Ordering::SeqCst);
        self.release_child(true);
    }

    fn release_child(&self, kill: bool) {
        *self.lines.lock().unwrap() = None;
        if let Some(mut child) = self.child.lock().unwrap().take() {
            if kill {
                let _ = child.kill();
            }
            let _ = child.wait();
        }
    }

    /// Whether `run` is still the page to keep: not replaced, not stopped.
    fn is_current(&self, run: u64) -> bool {
        !self.stopped.load(Ordering::SeqCst) && self.run.load(Ordering::SeqCst) == run
    }

    fn load(&self) {
        let run = self.run.fetch_add(1, Ordering::SeqCst) + 1;
        let url = self.url();
        self.hooks.clone().loading(&url, false);
        let mut init = self.init.clone();
        init["url"] = json!(url);
        match spawn() {
            Ok((child, stdin, stdout)) => {
                let (tx, rx) = channel::<String>();
                let _ = tx.send(json!({ "init": init }).to_string());
                *self.lines.lock().unwrap() = Some(tx);
                *self.child.lock().unwrap() = Some(child);
                std::thread::spawn(move || write_lines(stdin, rx));
                let page = self.weak.clone();
                std::thread::spawn(move || read_lines(page, run, stdout));
            }
            Err(e) => {
                eprintln!("error: could not start the {} page: {e}", self.label);
                self.ended(run, "could not start");
            }
        }
    }

    /// The page of `run` ended: it is loaded again unless it was replaced or
    /// stopped in the meantime.
    fn ended(&self, run: u64, why: &str) {
        if !self.is_current(run) {
            return;
        }
        self.release_child(false);
        self.evals.lock().unwrap().clear();
        let wait = self.reloads.lock().unwrap().wait(Instant::now());
        eprintln!(
            "warning: the page of the {} window {why}; loading it again in {}s",
            self.label,
            wait.as_secs()
        );
        self.hooks.clone().loading(&self.url(), false);
        let page = self.weak.clone();
        std::thread::spawn(move || {
            std::thread::sleep(wait);
            if let Some(page) = page.upgrade().filter(|page| page.is_current(run)) {
                page.load();
            }
        });
    }

    fn heard(&self, message: Value) {
        if let Some(body) = message.get("ipc").and_then(Value::as_str) {
            if let Some(page) = self.weak.upgrade() {
                self.hooks.clone().ipc(page, self.url(), body.to_string());
            }
        } else if let Some(fetch) = message.get("fetch") {
            self.fetch(fetch);
        } else if let Some(done) = message.get("evaluated") {
            let id = done.get("id").and_then(Value::as_u64).unwrap_or(0);
            let value = done.get("value").and_then(Value::as_str).unwrap_or("null");
            if let Some(callback) = self.evals.lock().unwrap().remove(&id) {
                callback(value.to_string());
            }
        } else if message.get("loaded").is_some() {
            self.hooks.clone().loading(&self.url(), true);
        } else if message.get("reload").is_some() {
            let page = self.weak.clone();
            std::thread::spawn(move || page.upgrade().map(|page| page.reload()));
        }
    }

    fn fetch(&self, asked: &Value) {
        let id = asked.get("id").cloned().unwrap_or(Value::Null);
        let Some(request) = request_of(asked) else {
            self.send(json!({ "fetched": { "id": id, "status": 400, "headers": [], "body": "" } }));
            return;
        };
        let page = self.weak.clone();
        self.hooks.clone().fetch(
            request,
            Box::new(move |response| {
                if let Some(page) = page.upgrade() {
                    page.send(json!({ "fetched": answer_of(id, response) }));
                }
            }),
        );
    }
}

fn request_of(asked: &Value) -> Option<http::Request<Vec<u8>>> {
    let mut request = http::Request::builder()
        .method(asked.get("method")?.as_str()?)
        .uri(asked.get("url")?.as_str()?);
    for pair in asked.get("headers")?.as_array()? {
        if let (Some(name), Some(value)) = (pair.get(0)?.as_str(), pair.get(1)?.as_str()) {
            request = request.header(name, value);
        }
    }
    let body = match asked.get("body").and_then(Value::as_str) {
        Some(body) => base64::engine::general_purpose::STANDARD
            .decode(body)
            .ok()?,
        None => Vec::new(),
    };
    request.body(body).ok()
}

fn answer_of(id: Value, response: http::Response<Cow<'static, [u8]>>) -> Value {
    let headers: Vec<Value> = response
        .headers()
        .iter()
        .filter_map(|(name, value)| Some(json!([name.as_str(), value.to_str().ok()?])))
        .collect();
    json!({
        "id": id,
        "status": response.status().as_u16(),
        "headers": headers,
        "body": base64::engine::general_purpose::STANDARD.encode(response.body()),
    })
}

/// Writes what is queued in one go: a burst from several terminals leaves as
/// one write rather than two a line.
fn write_lines(stdin: ChildStdin, rx: Receiver<String>) {
    let mut out = BufWriter::new(stdin);
    while let Ok(first) = rx.recv() {
        let mut line = Some(first);
        while let Some(next) = line {
            if out.write_all(next.as_bytes()).is_err() || out.write_all(b"\n").is_err() {
                return;
            }
            line = rx.try_recv().ok();
        }
        if out.flush().is_err() {
            return;
        }
    }
}

fn read_lines(page: Weak<Page>, run: u64, stdout: ChildStdout) {
    let mut lines = BufReader::new(stdout).lines();
    while let Some(Ok(line)) = lines.next() {
        let Some(page) = page.upgrade() else { return };
        match serde_json::from_str::<Value>(&line) {
            Ok(message) => page.heard(message),
            Err(_) => eprintln!("page: {line}"),
        }
    }
    if let Some(page) = page.upgrade() {
        page.ended(run, "ended");
    }
}

/// The page's own files: beside the binary on a host (/opt/lpm/page), in the
/// checkout for a build run from it.
fn page_dir() -> Option<PathBuf> {
    if let Some(dir) = std::env::var_os("LPM_PAGE_DIR").filter(|d| !d.is_empty()) {
        return Some(PathBuf::from(dir));
    }
    let beside = std::env::current_exe().ok()?.parent()?.join("page");
    if beside.join("page.mjs").is_file() {
        return Some(beside);
    }
    let checkout = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../dist-headless");
    checkout.join("page.mjs").is_file().then_some(checkout)
}

/// The Node that runs it: the one shipped beside the binary, else the system's.
fn node() -> PathBuf {
    if let Some(node) = std::env::var_os("LPM_PAGE_NODE").filter(|n| !n.is_empty()) {
        return PathBuf::from(node);
    }
    std::env::current_exe()
        .ok()
        .and_then(|exe| Some(exe.parent()?.join("node/bin/node")))
        .filter(|node| node.is_file())
        .unwrap_or_else(|| PathBuf::from("node"))
}

fn spawn() -> std::io::Result<(Child, ChildStdin, ChildStdout)> {
    let dir = page_dir().ok_or_else(|| std::io::Error::other("its files are missing"))?;
    let mut child = crate::osproc::command(node())
        .arg(dir.join("page.mjs"))
        .current_dir(&dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::inherit())
        .spawn()?;
    let stdin = child
        .stdin
        .take()
        .ok_or_else(|| std::io::Error::other("no stdin"))?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| std::io::Error::other("no stdout"))?;
    Ok((child, stdin, stdout))
}
