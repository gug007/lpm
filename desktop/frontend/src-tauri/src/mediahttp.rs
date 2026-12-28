//! Video preview on Linux. WebKitGTK's GStreamer player only streams http(s),
//! blob and data sources, never an app-registered scheme, so a `<video>` can't
//! load `lpm-media://`. The same handler is served over loopback HTTP instead,
//! under a random per-run token so no other page or local user can guess a URL.

use crate::rt::AppHandle;

/// `http://127.0.0.1:<port>/<token>`; the media path follows as one
/// percent-encoded segment. Starts the listener on first use.
#[tauri::command(async)]
pub fn media_http_base(app: AppHandle) -> Result<String, String> {
    #[cfg(target_os = "linux")]
    {
        static BASE: std::sync::OnceLock<Result<String, String>> = std::sync::OnceLock::new();
        BASE.get_or_init(|| start(app)).clone()
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = app;
        Err("video streams through the lpm-media scheme here".into())
    }
}

/// The media path of a request. What follows its "?" only tells one version of
/// the file from another.
#[cfg(any(target_os = "linux", test))]
fn segment<'a>(target: &'a str, prefix: &str) -> Option<&'a str> {
    target.split('?').next()?.strip_prefix(prefix)
}

#[cfg(target_os = "linux")]
fn start(app: AppHandle) -> Result<String, String> {
    use crate::loopbackhttp::{self, empty};
    use tauri::http::{header, HeaderValue, StatusCode};
    let mut raw = [0u8; 16];
    getrandom::fill(&mut raw).map_err(|e| format!("media server: {e}"))?;
    let token = hex::encode(raw);
    let prefix = format!("/{token}/");
    let port = loopbackhttp::start("media-http", move |asked| {
        match segment(&asked.target, &prefix) {
            Some(segment) => {
                let range = asked.range.as_deref();
                let mut media = crate::mediaproto::serve_path(&app, segment, asked.head, range);
                let anyone = HeaderValue::from_static("*");
                media
                    .headers_mut()
                    .insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, anyone);
                media
            }
            None => empty(StatusCode::NOT_FOUND),
        }
    })?;
    Ok(format!("http://127.0.0.1:{port}/{token}"))
}

#[cfg(test)]
mod tests {
    use super::segment;

    #[test]
    fn leaves_the_version_out_of_the_path() {
        let of = |target| segment(target, "/token/");
        assert_eq!(of("/token/%2Fp%2Fa.png"), Some("%2Fp%2Fa.png"));
        assert_eq!(of("/token/%2Fp%2Fa%3F.png?v=17"), Some("%2Fp%2Fa%3F.png"));
        assert_eq!(of("/other/%2Fp%2Fa.png?v=17"), None);
    }
}
