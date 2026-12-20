use super::*;
use aws_lc_rs::signature::{Ed25519KeyPair, KeyPair};
use sha2::{Digest, Sha256};

const FILE: &str = "lpm-desktop-windows-amd64-setup.exe";
const SETUP: &[u8] = b"the installer";

struct Signer {
    pair: Ed25519KeyPair,
    keys: Vec<Vec<u8>>,
}

fn signer() -> Signer {
    let pair = Ed25519KeyPair::generate().unwrap();
    let keys = vec![pair.public_key().as_ref().to_vec()];
    Signer { pair, keys }
}

impl Signer {
    fn sign(&self, signed: &str) -> String {
        let signature = STANDARD.encode(self.pair.sign(signed.as_bytes()));
        format!("{signed}signature {signature}\n")
    }

    fn release(&self, version: &str, file: &str, bytes: &[u8]) -> String {
        let sha256 = hex::encode(Sha256::digest(bytes));
        self.sign(&format!(
            "{FIRST_LINE}\nversion {version}\nfile {file}\nsha256 {sha256}\n"
        ))
    }
}

/// A release page holding one `.sig`, or none.
fn page(sig: Option<String>) -> String {
    let port = crate::loopbackhttp::start("release-page", move |asked| {
        assert_eq!(asked.target, format!("/v9.9.9/{FILE}.sig"));
        match &sig {
            Some(sig) => tauri::http::Response::new(sig.clone().into_bytes()),
            None => crate::loopbackhttp::empty(tauri::http::StatusCode::NOT_FOUND),
        }
    });
    format!("http://127.0.0.1:{}/v9.9.9/{FILE}", port.unwrap())
}

fn install(signer: &Signer, sig: Option<String>) -> Result<(), String> {
    let dir = tempfile::tempdir().unwrap();
    let setup = dir.path().join("lpm-update-x-setup.exe");
    std::fs::write(&setup, SETUP).unwrap();
    let (url, keys) = (page(sig), signer.keys.clone());
    crate::updates::run_off_worker(move || check_with(&url, "9.9.9", &setup, &keys))
}

#[test]
fn only_the_release_that_was_asked_for_is_installed() {
    let lpm = signer();
    assert_eq!(
        install(&lpm, Some(lpm.release("9.9.9", FILE, SETUP))),
        Ok(())
    );
    let refused = [
        (
            "a swapped file",
            lpm.release("9.9.9", FILE, b"another installer"),
        ),
        ("an older release", lpm.release("1.0.0", FILE, SETUP)),
        (
            "another file's",
            lpm.release("9.9.9", "lpm-host-linux-amd64.tar.gz", SETUP),
        ),
        ("someone else's key", signer().release("9.9.9", FILE, SETUP)),
        ("no signature", "nothing here".into()),
    ];
    for (why, sig) in refused {
        assert_eq!(install(&lpm, Some(sig)), Err(NOT_OURS.into()), "{why}");
    }
    assert_eq!(install(&lpm, None), Err(UNSIGNED.into()));
}

#[test]
fn nothing_can_be_added_to_what_was_signed() {
    let lpm = signer();
    let sig = lpm.release("9.9.9", FILE, SETUP);
    assert_eq!(read(&sig, &lpm.keys).unwrap().version, "9.9.9");
    assert!(read(&sig.replace("9.9.9", "9.9.8"), &lpm.keys).is_none());
    assert!(read(&format!("version 1.0.0\n{sig}"), &lpm.keys).is_none());
    let sha = "ab".repeat(32);
    for signed in [
        format!("another-format\nversion 9.9.9\nfile {FILE}\nsha256 {sha}\n"),
        format!("{FIRST_LINE}\nversion 9.9.9;id\nfile {FILE}\nsha256 {sha}\n"),
        format!("{FIRST_LINE}\nversion 9.9.9\nfile {FILE}\nsha256 $(id)\n"),
        format!("{FIRST_LINE}\nversion 9.9.9\nfile {FILE}\nsha256 {sha}\nmore\n"),
    ] {
        assert!(read(&lpm.sign(&signed), &lpm.keys).is_none(), "{signed}");
    }
}

#[test]
fn any_of_the_keys_may_have_signed() {
    let (old, new) = (signer(), signer());
    let both = [old.keys.clone(), new.keys.clone()].concat();
    for lpm in [&old, &new] {
        assert!(read(&lpm.release("1.0.0", FILE, SETUP), &both).is_some());
    }
    assert!(read(&old.release("1.0.0", FILE, SETUP), &new.keys).is_none());
}

#[test]
fn the_keys_file_holds_only_whole_keys() {
    let lines = KEYS.lines().map(str::trim);
    let written = lines
        .filter(|l| !l.is_empty() && !l.starts_with('#'))
        .count();
    let read = keys(KEYS);
    assert_eq!(read.len(), written, "a line isn't a key");
    assert!(read.iter().all(|key| key.len() == 32));
}

/// What the release workflow writes, read the way the app reads it.
#[cfg(unix)]
#[test]
#[ignore = "needs OpenSSL 3: cargo test -- --ignored updateproof"]
fn the_workflows_signature_is_read() {
    let dir = tempfile::tempdir().unwrap();
    let scripts = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../scripts");
    let file = dir.path().join(FILE);
    let (pem, public) = (dir.path().join("key.pem"), dir.path().join("keys.txt"));
    std::fs::write(&file, SETUP).unwrap();
    let sh = |script: &str, args: &[&std::ffi::OsStr], key: &str| {
        let out = std::process::Command::new("sh")
            .arg(scripts.join(script))
            .args(args)
            .env("RELEASE_KEYS_FILE", &public)
            .env("RELEASE_SIGNING_KEY", key)
            .output()
            .unwrap();
        (
            out.status.success(),
            format!(
                "{}{}",
                String::from_utf8_lossy(&out.stdout),
                String::from_utf8_lossy(&out.stderr)
            ),
        )
    };
    let sign = |key: &str| {
        sh(
            "sign-release-file.sh",
            &["9.9.9".as_ref(), file.as_ref()],
            key,
        )
    };
    let sig = dir.path().join(format!("{FILE}{SUFFIX}"));

    std::fs::write(&public, "# none yet\n").unwrap();
    assert!(sign("").0 && !sig.exists(), "unsigned until there is a key");
    let made = sh(
        "release-key.sh",
        &["--no-secret".as_ref(), pem.as_ref()],
        "",
    );
    assert!(made.0, "{}", made.1);
    let key = std::fs::read_to_string(&pem).unwrap();
    assert!(!sign("").0, "a release lpm would refuse isn't published");

    let signed = sign(&key);
    assert!(signed.0, "{}", signed.1);
    let keys = keys(&std::fs::read_to_string(&public).unwrap());
    let proof = read(&std::fs::read_to_string(&sig).unwrap(), &keys).unwrap();
    assert_eq!(
        (proof.version.as_str(), proof.file.as_str()),
        ("9.9.9", FILE)
    );
    assert_eq!(proof.sha256, hex::encode(Sha256::digest(SETUP)));

    std::fs::write(&public, format!("{}\n", STANDARD.encode([7u8; 32]))).unwrap();
    assert!(!sign(&key).0, "a key lpm doesn't know");
}
