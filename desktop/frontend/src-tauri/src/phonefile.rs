// Byte-range reads behind the phone's file preview. A path tapped in a terminal
// can point anywhere on this machine (a rendered video under ~/Movies, a build
// artifact) and be any type, so the phone pulls it in slices and previews the
// reassembled file itself. Unlike `readFile` this is not confined to the project:
// a paired phone already drives a shell here, so it grants nothing new.
use crate::project_paths::locate_here;
use crate::sshexec::remote_project_for_path;
use base64::Engine as _;
use serde_json::{json, Value};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

pub const MAX_CHUNK: u64 = 1024 * 1024;
// A path read off a terminal can be a guess (a line-wrapped path, rejoined), so
// the phone tries the next reading when a reply says the file isn't there.
const NOT_FOUND: &str = "File not found.";

#[derive(Debug)]
struct Chunk {
    size: u64,
    mtime: u64,
    data: Vec<u8>,
}

/// `~/…` and absolute paths stand alone; anything else is relative to `root`.
fn resolve(root: Option<&str>, raw: &str) -> Result<PathBuf, String> {
    let raw = raw.trim();
    if raw.is_empty() {
        return Err("No file to open.".into());
    }
    #[cfg(windows)]
    let msys = msys_to_windows(raw);
    #[cfg(windows)]
    let raw = msys.as_deref().unwrap_or(raw);
    let expanded = PathBuf::from(crate::config::expand_home(raw));
    if expanded.is_absolute() {
        return Ok(expanded);
    }
    match root.filter(|r| !r.is_empty()) {
        Some(r) => Ok(Path::new(r).join(expanded)),
        None => Err(NOT_FOUND.into()),
    }
}

/// Terminals on Windows run Git Bash, which prints `C:\Users\…` as
/// `/c/Users/…`; that is the form a path tapped there arrives in.
#[cfg(any(windows, test))]
pub(crate) fn msys_to_windows(raw: &str) -> Option<String> {
    let rest = raw.strip_prefix('/')?;
    let mut chars = rest.chars();
    let drive = chars.next().filter(char::is_ascii_alphabetic)?;
    let tail = chars.as_str();
    if !(tail.is_empty() || tail.starts_with('/')) {
        return None;
    }
    Some(format!(
        "{}:\\{}",
        drive.to_ascii_uppercase(),
        tail.trim_start_matches('/').replace('/', "\\")
    ))
}

/// What to send a phone for the file git or a pull request names `path`, so that
/// asking for it back stays in the project; None when it leads out. Whoever wrote
/// the branch chose the name, so `~` in it is only a folder's. An SSH project's
/// path stays as it is: the phone can't open its files.
pub(crate) fn repo_file(root: &str, path: &str) -> Option<String> {
    if remote_project_for_path(root).is_some() {
        return Some(path.to_string());
    }
    let climbs = path.split(['/', '\\']).any(|part| part == "..");
    let named = format!("./{path}");
    if climbs || locate_here(root, &named).leads_out {
        return None;
    }
    let plain = !path.starts_with(['~', '/']) && Path::new(path).is_relative();
    Some(if plain { path.to_string() } else { named })
}

fn read_chunk(path: &Path, offset: u64, length: u64) -> Result<Chunk, String> {
    let meta = std::fs::metadata(path).map_err(|_| NOT_FOUND.to_string())?;
    if meta.is_dir() {
        return Err("That path is a folder, not a file.".into());
    }
    let size = meta.len();
    let mtime = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let want = length.min(MAX_CHUNK).min(size.saturating_sub(offset));
    let mut data = Vec::with_capacity(want as usize);
    if want > 0 {
        let mut f = std::fs::File::open(path).map_err(|e| e.to_string())?;
        f.seek(SeekFrom::Start(offset)).map_err(|e| e.to_string())?;
        f.take(want)
            .read_to_end(&mut data)
            .map_err(|e| e.to_string())?;
    }
    Ok(Chunk { size, mtime, data })
}

/// The file's path inside the project at `root`, `/`-separated as git lists it;
/// empty when it lies outside.
fn in_project(root: Option<&str>, path: &Path) -> String {
    root.filter(|r| !r.is_empty())
        .and_then(|r| crate::project_paths::place_in(Path::new(r), path))
        .unwrap_or_default()
}

/// A file beside a page sent to the phone (remote_popup.rs): `rel` is from the
/// page's folder and, as the desktop's own view of the page reads, can't leave it.
fn beside_page(token: &str, rel: &str) -> Result<PathBuf, String> {
    let folder =
        crate::remote_popup::page_folder(token).ok_or("Open this page again to load its files.")?;
    crate::htmlproto::resolve(&folder, rel.trim_start_matches('/'))
        .map(|(path, _)| path)
        .map_err(|status| {
            if status == tauri::http::StatusCode::NOT_FOUND {
                NOT_FOUND.to_string()
            } else {
                "Only the files in the page's folder load with it.".to_string()
            }
        })
}

/// The `fileChunk` reply. `project` supplies the folder relative paths resolve
/// against; an SSH project's files live on another machine, so they're refused.
/// With `page`, the path is a file beside that page instead.
pub fn chunk_reply(
    project: &str,
    raw: &str,
    page: Option<&str>,
    offset: u64,
    length: u64,
    req_id: Value,
) -> Value {
    let root = if project.is_empty() {
        None
    } else {
        crate::config::project_root(project).ok()
    };
    let root_dir = root.as_ref().map(|(r, _)| r.as_str());
    let path = match (page, &root) {
        (Some(token), _) => beside_page(token, raw),
        (None, Some((_, true))) => {
            Err("Files on an SSH server can't be previewed yet.".to_string())
        }
        (None, _) => resolve(root_dir, raw),
    };
    let result = path.and_then(|p| read_chunk(&p, offset, length).map(|c| (p, c)));
    let mut reply = match result {
        Ok((path, c)) => json!({
            "t": "fileChunk",
            "ok": true,
            "path": path.to_string_lossy(),
            "projectPath": in_project(root_dir, &path),
            "size": c.size,
            "mtime": c.mtime,
            "offset": offset,
            "data": base64::engine::general_purpose::STANDARD.encode(&c.data),
        }),
        Err(e) => json!({ "t": "fileChunk", "ok": false, "missing": e == NOT_FOUND, "error": e }),
    };
    if !req_id.is_null() {
        reply["reqId"] = req_id;
    }
    reply
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_file(bytes: &[u8]) -> (tempfile::TempDir, PathBuf) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("clip.mp4");
        std::fs::write(&path, bytes).unwrap();
        (dir, path)
    }

    #[test]
    fn resolve_keeps_absolute_and_expands_home() {
        assert_eq!(
            resolve(Some("/p"), "/srv/b.mp4").unwrap(),
            PathBuf::from("/srv/b.mp4")
        );
        let home = dirs::home_dir().unwrap();
        assert_eq!(
            resolve(None, "~/Movies/x.mp4").unwrap(),
            home.join("Movies/x.mp4")
        );
    }

    #[test]
    fn git_bash_drive_paths_map_to_windows_ones() {
        assert_eq!(
            msys_to_windows("/c/Users/dev/clip.mp4").as_deref(),
            Some(r"C:\Users\dev\clip.mp4")
        );
        assert_eq!(msys_to_windows("/d").as_deref(), Some(r"D:\"));
        assert_eq!(msys_to_windows("/srv/app"), None);
        assert_eq!(msys_to_windows("relative/x"), None);
    }

    #[test]
    fn resolve_joins_relative_to_root_and_needs_one() {
        assert_eq!(
            resolve(Some("/proj"), "scripts/beats.js").unwrap(),
            PathBuf::from("/proj/scripts/beats.js")
        );
        assert!(resolve(None, "scripts/beats.js").is_err());
        assert!(resolve(Some(""), "scripts/beats.js").is_err());
        assert!(resolve(Some("/proj"), "  ").is_err());
    }

    #[cfg(unix)]
    #[test]
    fn a_repo_file_is_sent_only_inside_the_project() {
        let (dir, other) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        std::fs::write(other.path().join("key"), "x").unwrap();
        std::os::unix::fs::symlink(other.path().join("key"), dir.path().join("out")).unwrap();
        let root = dir.path().to_str().unwrap();
        for path in ["src/a.ts", "~/.ssh/config", "/etc/hosts"] {
            let sent = repo_file(root, path).unwrap();
            let asked = resolve(Some(root), &sent).unwrap();
            assert_eq!(asked, dir.path().join(format!("./{path}")), "{path}");
        }
        assert_eq!(repo_file(root, "src/a.ts").as_deref(), Some("src/a.ts"));
        for path in ["../key", "src/../../key", "a\\..\\..\\key", "out"] {
            assert_eq!(repo_file(root, path), None, "{path}");
        }
    }

    #[test]
    fn read_chunk_slices_and_reports_size() {
        let (_d, path) = temp_file(b"0123456789");
        let c = read_chunk(&path, 3, 4).unwrap();
        assert_eq!(c.data, b"3456");
        assert_eq!(c.size, 10);
        assert!(c.mtime > 0);
        assert_eq!(read_chunk(&path, 8, 100).unwrap().data, b"89");
        assert!(read_chunk(&path, 50, 4).unwrap().data.is_empty());
    }

    #[test]
    fn read_chunk_caps_length() {
        let (_d, path) = temp_file(&vec![7u8; (MAX_CHUNK + 10) as usize]);
        assert_eq!(
            read_chunk(&path, 0, u64::MAX).unwrap().data.len() as u64,
            MAX_CHUNK
        );
    }

    #[test]
    fn read_chunk_rejects_missing_and_folders() {
        let dir = tempfile::tempdir().unwrap();
        assert!(read_chunk(dir.path(), 0, 10)
            .unwrap_err()
            .contains("folder"));
        assert!(read_chunk(&dir.path().join("nope.png"), 0, 10).is_err());
    }

    #[test]
    fn reply_echoes_req_id_and_encodes_data() {
        let (_d, path) = temp_file(b"hello");
        let v = chunk_reply("", path.to_str().unwrap(), None, 1, 3, json!("r1"));
        assert_eq!(v["ok"], true);
        assert_eq!(v["reqId"], "r1");
        assert_eq!(v["size"], 5);
        assert_eq!(v["offset"], 1);
        assert_eq!(v["data"], "ZWxs");
        let missing = chunk_reply("", "relative/x.png", None, 0, 3, Value::Null);
        assert_eq!(missing["ok"], false);
        assert_eq!(missing["missing"], true);
        assert!(missing.get("reqId").is_none());
        let dir = chunk_reply("", _d.path().to_str().unwrap(), None, 0, 3, Value::Null);
        assert_eq!(dir["missing"], false);
    }

    #[test]
    fn a_page_reads_only_beside_itself() {
        let tmp = tempfile::tempdir().unwrap();
        let site = tmp.path().join("site");
        std::fs::create_dir_all(site.join("stories/one")).unwrap();
        std::fs::write(site.join("app.html"), "<p>").unwrap();
        std::fs::write(site.join("stories/one/tale.mp3"), b"ID3abc").unwrap();
        std::fs::write(tmp.path().join("secret.txt"), "key").unwrap();
        let site = site.canonicalize().unwrap();
        let page = crate::remote_popup::lend(&site.join("app.html")).unwrap();
        let read = |path: &str| chunk_reply("", path, Some(&page), 0, 3, Value::Null);

        let tale = read("stories/one/tale.mp3");
        assert_eq!(tale["ok"], true);
        assert_eq!(tale["size"], 6);
        assert_eq!(tale["data"], "SUQz");
        assert_eq!(read("/stories/one/tale.mp3")["ok"], true);
        assert_eq!(read("missing.js")["missing"], true);
        let up = read("../secret.txt");
        assert_eq!(up["ok"], false);
        assert_eq!(up["missing"], false);
        assert_eq!(
            read(tmp.path().join("secret.txt").to_str().unwrap())["ok"],
            false
        );
        let gone = chunk_reply("", "app.html", Some("no-such-page"), 0, 3, Value::Null);
        assert_eq!(gone["ok"], false);
    }

    #[test]
    fn in_project_names_the_file_as_git_does_and_nothing_outside() {
        let base = tempfile::tempdir().unwrap();
        let root = base.path().join("storefront");
        std::fs::create_dir_all(root.join("app")).unwrap();
        std::fs::write(root.join("app/page.tsx"), "x").unwrap();
        std::fs::create_dir_all(base.path().join("storefront-wt/app")).unwrap();
        std::fs::write(base.path().join("storefront-wt/app/page.tsx"), "x").unwrap();
        let r = root.to_str();

        assert_eq!(in_project(r, &root.join("app/page.tsx")), "app/page.tsx");
        assert_eq!(in_project(r, &root.join("./app/page.tsx")), "app/page.tsx");
        assert_eq!(
            in_project(r, &base.path().join("storefront-wt/app/page.tsx")),
            ""
        );
        assert_eq!(
            in_project(r, &root.join("../storefront-wt/app/page.tsx")),
            ""
        );
        assert_eq!(
            in_project(r, &root.join("app/../app/page.tsx")),
            "app/page.tsx"
        );
        assert_eq!(in_project(r, &root), "");
        assert_eq!(in_project(None, &root.join("app/page.tsx")), "");
    }
}
