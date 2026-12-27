//! Node.js for a computer without one new enough for explaincast: the official
//! build, checked against the hash nodejs.org lists for it, in a folder of the
//! user's own, so no administrator is asked.
use super::download::fetch;
use crate::{osproc, sys};
use sha2::{Digest, Sha256};
use std::ffi::OsStr;
use std::path::{Path, PathBuf};

const RELEASES: &str = "https://nodejs.org/dist/latest-v24.x";
const OLDEST: u32 = 20;
const NPM: &str = if cfg!(windows) { "npm.cmd" } else { "npm" };

/// Whether the Node.js on PATH, which is the one videos are made with, will do.
pub(super) fn is_ready() -> bool {
    sys::which("npm") && is_new_enough("node")
}

fn is_new_enough(node: impl AsRef<OsStr>) -> bool {
    version(node).is_some_and(|major| major >= OLDEST)
}

fn version(node: impl AsRef<OsStr>) -> Option<u32> {
    let out = osproc::command(node).arg("--version").output().ok()?;
    major(&String::from_utf8_lossy(&out.stdout))
}

/// Whether `bin`, the folder of lpm's own Node.js, holds one that will do.
fn is_installed(bin: &Path) -> bool {
    bin.join(NPM).is_file() && is_new_enough(program(bin))
}

fn program(bin: &Path) -> PathBuf {
    bin.join(format!("node{}", std::env::consts::EXE_SUFFIX))
}

/// The 24 of "v24.12.0".
fn major(version: &str) -> Option<u32> {
    version
        .trim()
        .strip_prefix('v')?
        .split('.')
        .next()?
        .parse()
        .ok()
}

pub(super) fn install() -> Result<(), String> {
    let home = home()?;
    let bin = bin(&home);
    if !is_installed(&bin) {
        place(&download()?, &home)?;
    }
    use_from(&bin)?;
    if is_ready() {
        Ok(())
    } else {
        Err(behind(&bin, sys::find_on_path("node").as_deref()))
    }
}

/// Said when an older Node.js is still the one a terminal finds.
fn behind(bin: &Path, older: Option<&Path>) -> String {
    let bin = bin.display();
    match older {
        Some(older) => format!(
            "Node.js is in {bin}, but {} is older and comes first on your PATH. Update that one, or put {bin} first, then try again",
            older.display()
        ),
        None => format!("Node.js is in {bin}, which isn't on your PATH. Add it, then try again"),
    }
}

fn download() -> Result<Vec<u8>, String> {
    let sums = fetch(&format!("{RELEASES}/SHASUMS256.txt"))?;
    let (hash, file) = listed(&String::from_utf8_lossy(&sums), &build())
        .ok_or("nodejs.org has no Node.js for this computer")?;
    let archive = fetch(&format!("{RELEASES}/{file}"))?;
    if hex::encode(Sha256::digest(&archive)) != hash {
        return Err("The Node.js download isn't the file nodejs.org lists".into());
    }
    Ok(archive)
}

/// What the name of this computer's build ends with.
fn build() -> String {
    let cpu = if cfg!(target_arch = "aarch64") {
        "arm64"
    } else {
        "x64"
    };
    if cfg!(windows) {
        format!("-win-{cpu}.zip")
    } else {
        format!("-linux-{cpu}.tar.gz")
    }
}

/// The hash and name of the file in `sums` that ends with `build`.
fn listed(sums: &str, build: &str) -> Option<(String, String)> {
    sums.lines()
        .filter_map(|line| line.split_once("  "))
        .find(|(_, file)| file.ends_with(build))
        .map(|(hash, file)| (hash.to_string(), file.to_string()))
}

// Into ~/.local, whose bin is on PATH: what `npm install -g` adds lands there too.
#[cfg(unix)]
fn home() -> Result<PathBuf, String> {
    Ok(dirs::home_dir().ok_or("No home folder")?.join(".local"))
}

#[cfg(windows)]
fn home() -> Result<PathBuf, String> {
    let local = dirs::data_local_dir().ok_or("No folder for programs")?;
    Ok(local.join("Programs").join("nodejs"))
}

fn bin(home: &Path) -> PathBuf {
    if cfg!(windows) {
        home.into()
    } else {
        home.join("bin")
    }
}

// Its README and manuals stay out.
#[cfg(unix)]
fn place(archive: &[u8], home: &Path) -> Result<(), String> {
    super::download::unpack(archive, |path| {
        let inside: PathBuf = path.components().skip(1).collect();
        let wanted = inside.starts_with("bin") || inside.starts_with("lib");
        wanted.then(|| home.join(inside))
    })?;
    link_from(home).map_err(|e| format!("Couldn't link npm: {e}"))
}

// Node.js links npm to "../lib/…", which is another place where ~/.local/bin is
// itself a link, as dotfiles managers make it. So each says where that is in full.
#[cfg(unix)]
fn link_from(home: &Path) -> std::io::Result<()> {
    for name in ["npm", "npx", "corepack"] {
        let link = home.join("bin").join(name);
        let Ok(to) = std::fs::read_link(&link) else {
            continue;
        };
        if let Ok(inside) = to.strip_prefix("..") {
            std::fs::remove_file(&link)?;
            std::os::unix::fs::symlink(home.join(inside), &link)?;
        }
    }
    Ok(())
}

// Windows' own tar reads a .zip; the one Git brings, which may come first on
// PATH, doesn't.
#[cfg(windows)]
fn place(archive: &[u8], home: &Path) -> Result<(), String> {
    std::fs::create_dir_all(home).map_err(|e| e.to_string())?;
    let zip = tempfile::NamedTempFile::new().map_err(|e| e.to_string())?;
    std::fs::write(zip.path(), archive).map_err(|e| e.to_string())?;
    let system = std::env::var_os("SystemRoot").ok_or("No Windows folder")?;
    let tar = Path::new(&system).join("System32").join("tar.exe");
    super::run(
        osproc::command(tar)
            .arg("-xf")
            .arg(zip.path())
            .args(["--strip-components", "1", "-C"])
            .arg(home),
    )
}

/// The user's terminals are login shells, which say themselves what comes first,
/// and many add ~/.local/bin only once it's there.
#[cfg(unix)]
fn use_from(_bin: &Path) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    crate::login_env::reread_path();
    Ok(())
}

#[cfg(windows)]
fn use_from(bin: &Path) -> Result<(), String> {
    crate::cli_install_windows::add_to_path(bin)?;
    if !is_ready() {
        crate::cli_install_windows::put_first(bin);
    }
    Ok(())
}

/// Windows puts the computer's own PATH before the user's, so an older Node.js
/// there would be back in front each time lpm starts.
#[cfg(windows)]
pub(crate) fn keep_own_first() {
    let Some(bin) = home().ok().map(|home| bin(&home)) else {
        return;
    };
    let own = program(&bin);
    let is_first = || sys::find_on_path("node").is_some_and(|node| node == own);
    if own.is_file() && !is_first() && !is_ready() && is_installed(&bin) {
        crate::cli_install_windows::put_first(&bin);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_version_is_read_by_its_first_number() {
        assert_eq!(major("v24.12.0\n"), Some(24));
        assert_eq!(major("v18.19.1"), Some(18));
        assert_eq!(major(""), None);
        assert_eq!(major("node: not found"), None);
    }

    #[test]
    fn this_computers_build_is_found_with_its_hash() {
        let sums = "aa  node-v24.12.0-linux-arm64.tar.gz\nbb  node-v24.12.0-linux-arm64.tar.xz\ncc  node-v24.12.0-linux-x64.tar.gz\ndd  node-v24.12.0-win-x64.zip\n";
        let found = |build| listed(sums, build).map(|(hash, _)| hash);
        assert_eq!(found("-linux-x64.tar.gz").as_deref(), Some("cc"));
        assert_eq!(found("-linux-arm64.tar.gz").as_deref(), Some("aa"));
        assert_eq!(found("-win-x64.zip").as_deref(), Some("dd"));
        assert_eq!(found("-win-arm64.zip"), None);
    }

    #[test]
    fn an_older_one_in_front_is_named_with_the_way_out() {
        let said = behind(Path::new("/own/bin"), Some(Path::new("/usr/bin/node")));
        assert!(said.contains("/own/bin") && said.contains("/usr/bin/node"));
        assert!(behind(Path::new("/own/bin"), None).contains("isn't on your PATH"));
    }

    #[cfg(unix)]
    #[test]
    fn npm_is_found_where_the_folders_are_links_and_keep_their_mode() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let (home, dotfiles) = (dir.path().join("local"), dir.path().join("dotfiles/tools"));
        std::fs::create_dir_all(&home).unwrap();
        std::fs::create_dir_all(&dotfiles).unwrap();
        std::fs::create_dir(home.join("lib")).unwrap();
        let only_mine = PermissionsExt::from_mode(0o700);
        std::fs::set_permissions(home.join("lib"), only_mine).unwrap();
        std::os::unix::fs::symlink(&dotfiles, home.join("bin")).unwrap();

        place(&node_archive(), &home).unwrap();

        assert!(home.join("bin").is_symlink());
        assert!(dotfiles.join("node").is_file());
        let npm = std::fs::read_to_string(home.join("bin").join("npm")).unwrap();
        assert_eq!(npm, "npm's own");
        let mode = home.join("lib").metadata().unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o700);
        assert!(!home.join("README.md").exists());
    }

    /// As nodejs.org packs it: its folders are entries too, and npm is a link.
    #[cfg(unix)]
    fn node_archive() -> Vec<u8> {
        use tar::{EntryType, Header};
        let gz = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::fast());
        let mut tar = tar::Builder::new(gz);
        let header = |kind: EntryType, size: usize| {
            let mut header = Header::new_gnu();
            header.set_entry_type(kind);
            header.set_mode(0o755);
            header.set_size(size as u64);
            header
        };
        for folder in ["node/", "node/bin/", "node/lib/", "node/lib/node_modules/"] {
            tar.append_data(&mut header(EntryType::Directory, 0), folder, &[][..])
                .unwrap();
        }
        for (path, text) in [
            ("node/README.md", "readme"),
            ("node/bin/node", "node"),
            ("node/lib/node_modules/npm/bin/npm-cli.js", "npm's own"),
        ] {
            let mut header = header(EntryType::Regular, text.len());
            tar.append_data(&mut header, path, text.as_bytes()).unwrap();
        }
        tar.append_link(
            &mut header(EntryType::Symlink, 0),
            "node/bin/npm",
            "../lib/node_modules/npm/bin/npm-cli.js",
        )
        .unwrap();
        tar.into_inner().unwrap().finish().unwrap()
    }
}
