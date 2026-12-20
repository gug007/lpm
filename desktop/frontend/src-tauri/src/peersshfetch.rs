//! How a server gets lpm's release. The repo is public, so it downloads the file
//! itself rather than this computer sending 16MB up an SSH channel. Which file,
//! and what it must be, is settled here first: this computer checks the
//! release's signature (updateproof.rs) and the server installs nothing else.
use crate::peerssh::BYTES_MARK;
use crate::updatechannel::Channel;

const RELEASES: &str = "https://github.com/gug007/lpm/releases";
const HOST_TARBALL: &str = "lpm-host-linux-amd64.tar.gz";

/// The file a server downloads, and its SHA-256 when this build checks releases.
#[derive(Debug)]
pub(crate) struct HostRelease {
    url: String,
    sha256: Option<String>,
}

/// An app on the Beta update channel puts hosts on its own build, which the
/// latest stable release can be behind; otherwise hosts get that latest stable
/// release.
fn release_url(channel: Channel, app_version: &str) -> String {
    if channel == Channel::Beta && app_version != "dev" {
        version_url(app_version)
    } else {
        format!("{RELEASES}/latest/download/{HOST_TARBALL}")
    }
}

fn version_url(version: &str) -> String {
    format!("{RELEASES}/download/v{version}/{HOST_TARBALL}")
}

pub(crate) fn host_release() -> Result<HostRelease, String> {
    let app_version = crate::updates::current_version();
    let url = release_url(Channel::current(), app_version.trim_start_matches('v'));
    if !crate::updateproof::required() {
        return Ok(HostRelease { url, sha256: None });
    }
    let asked = url.clone();
    let proof = crate::updates::run_off_worker(move || crate::updateproof::fetch(&asked))?;
    vouched(url, proof)
}

/// The release `proof` is of, by its version: the latest can change while the
/// server downloads it.
fn vouched(url: String, proof: crate::updateproof::Proof) -> Result<HostRelease, String> {
    let by_version = version_url(&proof.version);
    if !url.contains("/latest/") && url != by_version {
        return Err(format!(
            "the lpm release at {url} is signed as lpm {}, so lpm didn't install it",
            proof.version
        ));
    }
    Ok(HostRelease {
        url: by_version,
        sha256: Some(proof.sha256),
    })
}

/// How the host pulls its own copy down. curl first because a server has it, wget
/// second because a container often has that instead — the images this runs on
/// are not all cloud VMs, and "curl: not found" from a machine that can perfectly
/// well download things reads as lpm being broken.
///
/// The download runs in the background while the script reports how much of it
/// has arrived each second, against the size the server announced (0 when it
/// didn't), which is what the setup's progress bar shows.
pub(crate) fn fetch_command(release: &HostRelease) -> String {
    let url = &release.url;
    let size = "$([ -f lpm-host.tar.gz ] && wc -c < lpm-host.tar.gz || echo 0)";
    let fetch = format!(
        "total=$({{ curl -fsSLI {url} 2>/dev/null || wget --spider -S {url} 2>&1; }} \
         | tr -d '\\r' | awk 'tolower($1)==\"content-length:\"{{n=$2}} END{{print n+0}}'); \
         if command -v curl >/dev/null 2>&1; then curl -fsSL {url} -o lpm-host.tar.gz & \
         elif command -v wget >/dev/null 2>&1; then wget -qO lpm-host.tar.gz {url} & \
         else echo 'that machine has neither curl nor wget, so it cannot download lpm' >&2; exit 1; fi; \
         pid=$!; \
         while kill -0 $pid 2>/dev/null; do echo \"{BYTES_MARK}{size}:$total\"; sleep 1; done; \
         wait $pid; echo \"{BYTES_MARK}{size}:$total\""
    );
    match &release.sha256 {
        Some(sha256) => format!("{fetch}; {}", check_command(sha256)),
        None => fetch,
    }
}

fn check_command(sha256: &str) -> String {
    format!(
        "[ \"$(sha256sum lpm-host.tar.gz | cut -d' ' -f1)\" = {sha256} ] || \
         {{ echo 'what that machine downloaded is not the lpm release it should be, so nothing was installed' >&2; exit 1; }}"
    )
}

#[cfg(test)]
pub(crate) fn unchecked() -> HostRelease {
    HostRelease {
        url: release_url(Channel::Stable, "dev"),
        sha256: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::updateproof::Proof;

    fn proof(version: &str) -> Proof {
        Proof {
            version: version.into(),
            file: HOST_TARBALL.into(),
            sha256: "ab".repeat(32),
        }
    }

    #[test]
    fn a_beta_app_puts_hosts_on_its_own_build() {
        assert_eq!(
            release_url(Channel::Beta, "1.5.0"),
            "https://github.com/gug007/lpm/releases/download/v1.5.0/lpm-host-linux-amd64.tar.gz"
        );
        let latest =
            "https://github.com/gug007/lpm/releases/latest/download/lpm-host-linux-amd64.tar.gz";
        assert_eq!(release_url(Channel::Stable, "1.5.0"), latest);
        assert_eq!(release_url(Channel::Beta, "dev"), latest);
    }

    #[test]
    fn a_host_downloads_the_release_that_was_vouched_for() {
        let latest = release_url(Channel::Stable, "1.5.0");
        let release = vouched(latest, proof("1.6.0")).unwrap();
        assert_eq!(release.url, version_url("1.6.0"));
        let script = fetch_command(&release);
        assert!(script.contains(&"ab".repeat(32)), "{script}");
        assert!(!script.contains("/latest/"), "{script}");
        let own = release_url(Channel::Beta, "1.5.0");
        assert!(vouched(own.clone(), proof("1.5.0")).is_ok());
        let older = vouched(own, proof("1.2.0")).unwrap_err();
        assert!(older.contains("signed as lpm 1.2.0"), "{older}");
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn a_swapped_download_stops_the_install() {
        use sha2::Digest;
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("lpm-host.tar.gz"), b"lpm").unwrap();
        let run = |sha256: &str| {
            let script = format!("set -e; {}; echo unpacked", check_command(sha256));
            let out = std::process::Command::new("sh")
                .args(["-c", &script])
                .current_dir(dir.path())
                .output()
                .unwrap();
            (out.status.code(), String::from_utf8(out.stdout).unwrap())
        };
        let ours = hex::encode(sha2::Sha256::digest(b"lpm"));
        assert_eq!(run(&ours), (Some(0), "unpacked\n".into()));
        assert_eq!(run(&"ab".repeat(32)), (Some(1), String::new()));
    }
}
