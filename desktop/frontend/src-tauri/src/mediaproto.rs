//! Streams local media files to the webview over the `lpm-media://` scheme.
//!
//! A `<video>` or `<audio>` element seeks by asking for byte ranges, so its bytes can't
//! travel as a command result the way an image preview's base64 does — a
//! 48 MB clip would be held in memory several times over and still wouldn't
//! seek. This serves one bounded chunk per request instead, so peak memory is
//! a chunk regardless of file size. A file on a paired Mac is read there a
//! chunk at a time (`mediapeer`).

use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

use crate::loopbackhttp::empty;
use tauri::http::{header, HeaderValue, Method, Request, Response, StatusCode};
use tauri::{AppHandle, Runtime, UriSchemeContext, UriSchemeResponder, Url};

pub const SCHEME: &str = "lpm-media";

/// wry hands WKWebView the whole response body in one allocation, so this is a
/// memory ceiling rather than a tuning knob.
pub(crate) const MAX_CHUNK: u64 = 1024 * 1024;

/// A request with no `Range` has to be answered in full. Past this size we
/// answer the first chunk as a 206 and let the media loader range-request the
/// rest, rather than materialising the file.
const MAX_FULL_READ: u64 = 8 * MAX_CHUNK;

const VIDEO_EXT: &[&str] = &["mp4", "m4v", "mov", "webm", "mkv", "avi", "ogv"];
pub(crate) const AUDIO_EXT: &[&str] = &[
    "mp3", "m4a", "aac", "wav", "flac", "ogg", "oga", "opus", "weba", "caf", "aif", "aiff",
];
pub(crate) const IMAGE_EXT: &[&str] = &["png", "jpg", "jpeg", "webp", "gif", "avif"];
const CAPTION_EXT: &[&str] = &["vtt"];

pub fn handle<R: Runtime>(
    ctx: UriSchemeContext<'_, R>,
    request: Request<Vec<u8>>,
    responder: UriSchemeResponder,
) {
    let label = ctx.webview_label().to_string();
    let app = ctx.app_handle().clone();
    // WKWebView calls the scheme handler on the main thread; seeking and
    // reading there would block the UI for the length of every chunk.
    std::thread::spawn(move || responder.respond(serve(&app, &label, &request)));
}

/// The bytes one request gets and where they sit in the file.
pub(crate) struct Chunk {
    pub len: u64,
    pub start: u64,
    pub end: u64,
    pub partial: bool,
    pub mime: String,
    pub data: Vec<u8>,
}

pub(crate) enum Media {
    Bytes(Chunk),
    /// The range starts past the end of a file this long.
    Unsatisfiable(u64),
}

fn serve<R: Runtime>(
    app: &AppHandle<R>,
    label: &str,
    request: &Request<Vec<u8>>,
) -> Response<Vec<u8>> {
    let origin = request.headers().get(header::ORIGIN);
    let dev = app.config().build.dev_url.as_ref();
    if !may_read(label, origin, dev.filter(|_| tauri::is_dev())) {
        return empty(StatusCode::FORBIDDEN);
    }
    let mut response = serve_path(
        app,
        request.uri().path().trim_start_matches('/'),
        request.method() == Method::HEAD,
        request
            .headers()
            .get(header::RANGE)
            .and_then(|v| v.to_str().ok()),
    );
    if let Some(origin) = origin {
        let readers = header::ACCESS_CONTROL_ALLOW_ORIGIN;
        response.headers_mut().insert(readers, origin.clone());
    }
    response
}

/// Registered protocols attach to EVERY webview, including the in-pane browser
/// that loads arbitrary remote pages — so this answers only our own frontend. A
/// page in a frame of ours, such as a previewed HTML file, may ask too, but then
/// it names its own origin, or "null".
fn may_read(label: &str, origin: Option<&HeaderValue>, dev: Option<&Url>) -> bool {
    crate::ipc_gate::is_app_webview(label) && origin.is_none_or(|from| is_app_origin(from, dev))
}

/// Where the app's own pages come from; `dev` while a dev server serves them.
fn is_app_origin(origin: &HeaderValue, dev: Option<&Url>) -> bool {
    const APP: [&str; 3] = [
        "tauri://localhost",
        "http://tauri.localhost",
        "https://tauri.localhost",
    ];
    APP.iter().any(|app| origin == app)
        || dev.is_some_and(|url| origin == url.origin().ascii_serialization().as_str())
}

/// One media request, wherever it came in: `segment` is the absolute path as
/// one percent-encoded segment, the way the frontend sends it.
pub(crate) fn serve_path<R: Runtime>(
    app: &AppHandle<R>,
    segment: &str,
    head: bool,
    range: Option<&str>,
) -> Response<Vec<u8>> {
    let Ok(decoded) = urlencoding::decode(segment) else {
        return empty(StatusCode::BAD_REQUEST);
    };

    // WebKit's media loader ranges from the first byte and never sends HEAD, so
    // HEAD only answers a hand-written probe, which needs the length alone.
    let range = if head { Some("bytes=0-0") } else { range };
    let media = match crate::mediapeer::split_peer_path(&decoded) {
        Some((slug, host_path)) => crate::mediapeer::fetch(app, slug, host_path, range),
        None => read(&decoded, range),
    };
    respond(media, head)
}

/// What one media request asks for, from this machine's disk: the whole file
/// when it is small and no range was asked for, otherwise one chunk.
pub(crate) fn read(path: &str, range: Option<&str>) -> Result<Media, StatusCode> {
    let path = crate::config::expand_home(path);
    let path = Path::new(&path);

    let ext_ok = path
        .extension()
        .and_then(|e| e.to_str())
        .map(str::to_ascii_lowercase)
        .is_some_and(|e| {
            [VIDEO_EXT, AUDIO_EXT, IMAGE_EXT, CAPTION_EXT]
                .iter()
                .any(|exts| exts.contains(&e.as_str()))
        });
    if !ext_ok {
        return Err(StatusCode::FORBIDDEN);
    }

    // Checked before opening: opening a FIFO waits for a writer that may never come.
    let meta = std::fs::metadata(path).map_err(|_| StatusCode::NOT_FOUND)?;
    if !meta.is_file() {
        return Err(StatusCode::FORBIDDEN);
    }
    let mut file = File::open(path).map_err(|_| StatusCode::NOT_FOUND)?;
    let len = meta.len();

    let requested = range.map(|v| parse_range(v, len));
    let (start, end) = match requested {
        Some(Some(range)) => range,
        Some(None) => return Ok(Media::Unsatisfiable(len)),
        None if len <= MAX_FULL_READ => (0, len.saturating_sub(1)),
        None => (0, MAX_CHUNK.min(len).saturating_sub(1)),
    };

    let nbytes = end + 1 - start;
    let mut data = Vec::with_capacity(nbytes as usize);
    if file.seek(SeekFrom::Start(start)).is_err()
        || file.take(nbytes).read_to_end(&mut data).is_err()
    {
        return Err(StatusCode::INTERNAL_SERVER_ERROR);
    }

    let mime = mime_guess::from_path(path)
        .first_or_octet_stream()
        .essence_str()
        .to_string();
    // A rangeless request for a file too big to send whole is still answered
    // partially — the media loader reads Content-Range and asks for the rest.
    let partial = requested.is_some() || nbytes < len;
    Ok(Media::Bytes(Chunk {
        len,
        start,
        end,
        partial,
        mime,
        data,
    }))
}

fn respond(media: Result<Media, StatusCode>, head: bool) -> Response<Vec<u8>> {
    let chunk = match media {
        Err(status) => return empty(status),
        Ok(Media::Unsatisfiable(len)) => {
            return Response::builder()
                .status(StatusCode::RANGE_NOT_SATISFIABLE)
                .header(header::CONTENT_RANGE, format!("bytes */{len}"))
                .body(Vec::new())
                .unwrap_or_else(|_| empty(StatusCode::INTERNAL_SERVER_ERROR));
        }
        Ok(Media::Bytes(chunk)) => chunk,
    };

    // wry sends no Content-Type of its own; without one the media engine has
    // nothing to dispatch on.
    let resp = Response::builder()
        .header(header::CONTENT_TYPE, &chunk.mime)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::ACCESS_CONTROL_EXPOSE_HEADERS, "content-range");
    if head {
        return resp
            .header(header::CONTENT_LENGTH, chunk.len)
            .body(Vec::new())
            .unwrap_or_else(|_| empty(StatusCode::INTERNAL_SERVER_ERROR));
    }

    // Content-Length is left to wry, which fills it from the body it is handed:
    // a value that disagrees with what is sent leaves WebKit waiting on bytes
    // that never arrive.
    let resp = if chunk.partial {
        resp.status(StatusCode::PARTIAL_CONTENT).header(
            header::CONTENT_RANGE,
            format!("bytes {}-{}/{}", chunk.start, chunk.end, chunk.len),
        )
    } else {
        resp.status(StatusCode::OK)
    };
    resp.body(chunk.data)
        .unwrap_or_else(|_| empty(StatusCode::INTERNAL_SERVER_ERROR))
}

/// Single-byte-range parse (`bytes=start-`, `bytes=start-end`, `bytes=-suffix`)
/// clamped to one chunk. `None` means unsatisfiable. Multipart ranges aren't
/// answered: media loaders never ask for them.
pub(crate) fn parse_range(header_value: &str, len: u64) -> Option<(u64, u64)> {
    if len == 0 {
        return None;
    }
    let spec = header_value.trim().strip_prefix("bytes=")?;
    let spec = spec.split(',').next()?.trim();
    let (from, to) = spec.split_once('-')?;

    let (start, end) = if from.is_empty() {
        let suffix: u64 = to.parse().ok()?;
        if suffix == 0 {
            return None;
        }
        (len.saturating_sub(suffix), len - 1)
    } else {
        let start: u64 = from.parse().ok()?;
        let end = if to.is_empty() {
            len - 1
        } else {
            to.parse::<u64>().ok()?.min(len - 1)
        };
        (start, end)
    };

    if start >= len || end < start {
        return None;
    }
    Some((start, start + (end - start).min(MAX_CHUNK - 1)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_apps_own_pages_may_read_media() {
        let dev = Url::parse("http://127.0.0.1:9245").unwrap();
        let app = |origin: &'static str, dev| {
            may_read("main", Some(&HeaderValue::from_static(origin)), dev)
        };
        assert!(may_read("main", None, None));
        assert!(!may_read("browser-3", None, None));
        assert!(app("tauri://localhost", None));
        assert!(app("http://tauri.localhost", None));
        assert!(app("http://127.0.0.1:9245", Some(&dev)));
        for other in [
            "null",
            "http://127.0.0.1:9245",
            "http://127.0.0.1:50123",
            "lpm-preview://localhost",
            "http://tauri.localhost.evil.example",
        ] {
            assert!(!app(other, None), "{other}");
        }
    }

    #[test]
    fn parses_open_ended_range() {
        assert_eq!(parse_range("bytes=0-", 100), Some((0, 99)));
        assert_eq!(parse_range("bytes=10-", 100), Some((10, 99)));
    }

    #[test]
    fn parses_closed_range_and_clamps_to_length() {
        assert_eq!(parse_range("bytes=0-49", 100), Some((0, 49)));
        assert_eq!(parse_range("bytes=50-999", 100), Some((50, 99)));
    }

    #[test]
    fn parses_suffix_range() {
        assert_eq!(parse_range("bytes=-20", 100), Some((80, 99)));
        assert_eq!(parse_range("bytes=-500", 100), Some((0, 99)));
    }

    #[test]
    fn caps_a_range_at_one_chunk() {
        let len = 8 * MAX_CHUNK;
        assert_eq!(parse_range("bytes=0-", len), Some((0, MAX_CHUNK - 1)));
    }

    #[test]
    fn serves_audio_with_its_type_and_still_refuses_other_files() {
        let dir = tempfile::tempdir().unwrap();
        for (name, mime) in [("song.MP3", "audio/mpeg"), ("memo.wav", "audio/wav")] {
            let path = dir.path().join(name);
            std::fs::write(&path, b"0123456789").unwrap();
            let Ok(Media::Bytes(chunk)) = read(&path.to_string_lossy(), Some("bytes=0-1")) else {
                panic!("{name} should be served");
            };
            assert_eq!(chunk.mime, mime);
            assert_eq!(chunk.data, b"01");
        }
        let notes = dir.path().join("notes.txt");
        std::fs::write(&notes, b"secret").unwrap();
        assert!(matches!(
            read(&notes.to_string_lossy(), None),
            Err(StatusCode::FORBIDDEN)
        ));
    }

    #[test]
    fn serves_gallery_images_and_captions_with_their_types() {
        let dir = tempfile::tempdir().unwrap();
        for (name, mime) in [
            ("hero.png", "image/png"),
            ("thumbnail.JPG", "image/jpeg"),
            ("tour.vtt", "text/vtt"),
        ] {
            let path = dir.path().join(name);
            std::fs::write(&path, b"0123456789").unwrap();
            let Ok(Media::Bytes(chunk)) = read(&path.to_string_lossy(), None) else {
                panic!("{name} should be served");
            };
            assert_eq!(chunk.mime, mime);
            assert!(!chunk.partial);
        }
    }

    #[test]
    fn rejects_unsatisfiable_ranges() {
        assert_eq!(parse_range("bytes=100-", 100), None);
        assert_eq!(parse_range("bytes=90-10", 100), None);
        assert_eq!(parse_range("bytes=-0", 100), None);
        assert_eq!(parse_range("bytes=0-", 0), None);
        assert_eq!(parse_range("items=0-", 100), None);
    }
}
