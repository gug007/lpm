//! Whether an app a Mac update brought is lpm, as Apple's signature on it says:
//! signed with lpm's own Developer ID, whole, and the version that was asked
//! for. Checked on the copy that is about to replace the running one, before
//! anything is removed.
use std::path::Path;
use std::process::Command;

const CODESIGN: &str = "/usr/bin/codesign";
const LPM: &str = r#"identifier "cx.lpm.desktop" and anchor apple generic and certificate 1[field.1.2.840.113635.100.6.2.6] exists and certificate leaf[field.1.2.840.113635.100.6.1.13] exists and certificate leaf[subject.OU] = "N7S7ZCZ5P7""#;

const NOT_OURS: &str =
    "That update isn't signed by lpm, so lpm didn't install it. Try again later, or download lpm from lpm.cx.";

pub(crate) fn check(app: &Path, version: &str) -> Result<(), String> {
    let folder = std::fs::symlink_metadata(app).is_ok_and(|m| m.is_dir());
    if !folder || !signed_as(app, LPM)? {
        return Err(NOT_OURS.into());
    }
    let brought = bundle_version(app).ok_or("couldn't read the update's version")?;
    if brought != version {
        return Err(format!(
            "lpm {version} was offered, but the download is lpm {brought}, so lpm didn't install it."
        ));
    }
    Ok(())
}

fn signed_as(app: &Path, requirement: &str) -> Result<bool, String> {
    let out = Command::new(CODESIGN)
        .args(["--verify", "--deep", "--strict"])
        .arg(format!("-R={requirement}"))
        .arg(app)
        .output()
        .map_err(|e| format!("couldn't check the update's signature: {e}"))?;
    if !out.status.success() {
        eprintln!("update refused: {}", String::from_utf8_lossy(&out.stderr));
    }
    Ok(out.status.success())
}

/// What the signature covers too: Info.plist is sealed in it.
fn bundle_version(app: &Path) -> Option<String> {
    let info = plist::Value::from_file(app.join("Contents/Info.plist")).ok()?;
    let version = info
        .as_dictionary()?
        .get("CFBundleShortVersionString")?
        .as_string()?;
    Some(version.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn app_at(dir: &Path, name: &str) -> std::path::PathBuf {
        let app = dir.join(name);
        std::fs::create_dir_all(app.join("Contents/MacOS")).unwrap();
        std::fs::copy("/usr/bin/true", app.join("Contents/MacOS/lpm-desktop")).unwrap();
        std::fs::write(
            app.join("Contents/Info.plist"),
            r#"<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>cx.lpm.desktop</string><key>CFBundleExecutable</key><string>lpm-desktop</string><key>CFBundleShortVersionString</key><string>9.9.9</string></dict></plist>"#,
        )
        .unwrap();
        app
    }

    #[test]
    fn an_app_lpm_didnt_sign_is_refused() {
        let dir = tempfile::tempdir().unwrap();
        let app = app_at(dir.path(), "lpm.app");
        assert_eq!(check(&app, "9.9.9").unwrap_err(), NOT_OURS);
        let signed = Command::new(CODESIGN)
            .args(["--sign", "-", "--force", "--deep"])
            .arg(&app)
            .output()
            .unwrap();
        assert!(signed.status.success(), "{signed:?}");
        assert!(signed_as(&app, r#"identifier "cx.lpm.desktop""#).unwrap());
        assert_eq!(check(&app, "9.9.9").unwrap_err(), NOT_OURS);
    }

    #[test]
    fn a_link_or_a_missing_app_is_refused() {
        let dir = tempfile::tempdir().unwrap();
        let link = dir.path().join("lpm.app");
        assert_eq!(check(&link, "1.0.0").unwrap_err(), NOT_OURS);
        std::os::unix::fs::symlink("/Applications/lpm.app", &link).unwrap();
        assert_eq!(check(&link, "1.0.0").unwrap_err(), NOT_OURS);
    }

    #[test]
    #[ignore = "needs a released lpm: LPM_RELEASED_APP=/path/to/lpm.app cargo test -- --ignored updatebundle"]
    fn a_released_lpm_is_taken_only_whole_and_as_itself() {
        let released = std::env::var("LPM_RELEASED_APP").unwrap();
        let dir = tempfile::tempdir().unwrap();
        let app = dir.path().join("lpm.app");
        let copied = Command::new("ditto").arg(&released).arg(&app).status();
        assert!(copied.unwrap().success());
        let version = bundle_version(&app).unwrap();
        assert_eq!(check(&app, &version), Ok(()));
        assert!(check(&app, "99.0.0").unwrap_err().contains(&version));
        let cli = app.join("Contents/MacOS/lpm-cli");
        std::fs::copy("/usr/bin/true", &cli).unwrap();
        assert_eq!(check(&app, &version).unwrap_err(), NOT_OURS);
    }
}
