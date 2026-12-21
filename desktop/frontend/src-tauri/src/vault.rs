// Shared 32-byte AES-256 vault key — port of desktop/vault/*.go.
//
// One key backs every at-rest-encryption feature. Where it lives is platform-
// specific: the login Keychain on macOS (vaultkeychain.rs), Credential Manager
// on Windows (vaultcred.rs), a 0600 file on Linux (vaultkeyfile.rs). This module
// owns the portable half — get-or-create, AES-256-GCM construction, and the
// passphrase-protected export/import wire format every backend shares.

use aes_gcm::aead::{Aead, KeyInit, Payload};
use aes_gcm::{Aes256Gcm, Nonce};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use serde::{Deserialize, Serialize};
use zeroize::Zeroize;

#[cfg(windows)]
use crate::vaultcred as native;
#[cfg(target_os = "macos")]
use crate::vaultkeychain as native;

pub const KEY_LEN: usize = 32;

/// One key lpm keeps in the OS keystore, or in a 0600 file under ~/.lpm.
pub struct KeyItem {
    /// The Keychain account, and the Credential Manager name after "lpm/".
    pub account: &'static str,
    pub label: &'static str,
    pub file: &'static str,
    /// Synced to the person's other Macs by iCloud Keychain when lpm may. The
    /// other stores never sync.
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    pub synced: bool,
}

/// The notes key, which backs every encrypted note.
pub const NOTES: KeyItem = KeyItem {
    account: "vault",
    label: "lpm vault key",
    file: "vault-key",
    synced: true,
};

// Where the key lives: the OS keystore, except on Linux and for a copy of lpm on
// a data directory of its own (a lesson, a test), which keep it in a 0600 file
// there and so never touch — or ask the user about — the real app's key.
fn fetch_stored_key(item: &KeyItem) -> Result<[u8; KEY_LEN], VaultError> {
    #[cfg(any(target_os = "macos", windows))]
    if !crate::config::own_data_dir() {
        return native::fetch_key(item);
    }
    crate::vaultkeyfile::fetch_key(item)
}

fn store_key(item: &KeyItem, key: &[u8]) -> Result<(), VaultError> {
    #[cfg(any(target_os = "macos", windows))]
    if !crate::config::own_data_dir() {
        return native::write_key(item, key);
    }
    crate::vaultkeyfile::write_key(item, key)
}

// --- export wire format constants (must match vault/export.go byte-for-byte) --
const EXPORT_VERSION: u32 = 1;
const EXPORT_KIND: &str = "lpm-vault-key";
const ARGON2_MEMORY: u32 = 64 * 1024; // KiB
const ARGON2_TIME: u32 = 3;
const ARGON2_PAR: u32 = 4;
const SALT_LEN: usize = 16;
const MIN_PASSPHRASE_LEN: usize = 8;
const KDF_ALGO: &str = "argon2id";
const ENC_ALGO: &str = "aes-256-gcm";
const AAD_PREFIX: &[u8] = b"lpm-vault";

#[derive(Debug)]
pub enum VaultError {
    /// Item exists but the OS denied access (bundle-id / signing-identity change).
    Denied,
    WrongPassphrase,
    EmptyPassphrase,
    KeyConflict,
    NotFound,
    /// Notes are here, but the key they were locked with isn't.
    NotesLocked,
    Other(String),
}

impl std::fmt::Display for VaultError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            #[cfg(target_os = "macos")]
            VaultError::Denied => write!(
                f,
                "vault: keychain item exists but access was denied (allow lpm to use 'lpm vault key' when macOS asks, then retry; delete it in Keychain Access only if you have no encrypted notes to keep)"
            ),
            #[cfg(windows)]
            VaultError::Denied => write!(
                f,
                "vault: a vault key already exists in Credential Manager but could not be read (remove the 'lpm/vault' entry only if you have no encrypted notes to keep)"
            ),
            #[cfg(all(unix, not(target_os = "macos")))]
            VaultError::Denied => write!(
                f,
                "vault: a vault key already exists but could not be read (check ownership and permissions of ~/.lpm/vault-key)"
            ),
            VaultError::WrongPassphrase => write!(f, "vault: wrong passphrase or corrupted export"),
            VaultError::EmptyPassphrase => write!(f, "vault: passphrase required"),
            #[cfg(target_os = "macos")]
            VaultError::KeyConflict => write!(
                f,
                "vault: local keychain holds a different vault key; delete it before importing"
            ),
            #[cfg(windows)]
            VaultError::KeyConflict => write!(
                f,
                "vault: Credential Manager holds a different vault key; remove the 'lpm/vault' entry before importing"
            ),
            #[cfg(all(unix, not(target_os = "macos")))]
            VaultError::KeyConflict => write!(
                f,
                "vault: this machine holds a different vault key; remove ~/.lpm/vault-key before importing"
            ),
            #[cfg(target_os = "macos")]
            VaultError::NotFound => write!(f, "vault: keychain item not found"),
            #[cfg(not(target_os = "macos"))]
            VaultError::NotFound => write!(f, "vault: no vault key stored on this machine"),
            VaultError::NotesLocked => write!(
                f,
                "Your notes are locked and their key is missing. Restore the key in Settings › Backup & transfer. If you have no backup of it, move the ~/.lpm/notes folder away to start new notes."
            ),
            VaultError::Other(s) => write!(f, "{s}"),
        }
    }
}

impl std::error::Error for VaultError {}

impl From<VaultError> for String {
    fn from(e: VaultError) -> String {
        e.to_string()
    }
}

/// The shared key, created on first use — unless notes are already here, locked
/// with a key that is gone. A new one couldn't open them, and `import_key` would
/// then refuse the backup that can.
pub fn key() -> Result<[u8; KEY_LEN], VaultError> {
    match fetch_stored_key(&NOTES) {
        Err(VaultError::NotFound) if has_notes(&crate::config::lpm_dir().join("notes")) => {
            Err(VaultError::NotesLocked)
        }
        Err(VaultError::NotFound) => create_key(&NOTES),
        stored => stored,
    }
}

/// Whether any project's encrypted notes are under `dir`.
fn has_notes(dir: &std::path::Path) -> bool {
    std::fs::read_dir(dir).is_ok_and(|projects| {
        projects
            .flatten()
            .any(|p| std::fs::metadata(p.path().join("notes.db")).is_ok_and(|m| m.len() > 0))
    })
}

/// `item`'s key, created on first use.
pub fn key_of(item: &KeyItem) -> Result<[u8; KEY_LEN], VaultError> {
    match fetch_stored_key(item) {
        Ok(k) => Ok(k),
        Err(VaultError::NotFound) => create_key(item),
        Err(e) => Err(e),
    }
}

fn create_key(item: &KeyItem) -> Result<[u8; KEY_LEN], VaultError> {
    let mut key = [0u8; KEY_LEN];
    getrandom::fill(&mut key)
        .map_err(|e| VaultError::Other(format!("vault: generate key: {e}")))?;
    store_key(item, &key)?;
    Ok(key)
}

// --- AEAD + export/import ----------------------------------------------------

#[derive(Serialize, Deserialize)]
struct ExportedKey {
    v: u32,
    kind: String,
    kdf: Kdf,
    enc: Enc,
}

#[derive(Serialize, Deserialize)]
struct Kdf {
    alg: String,
    salt: String,
    m: u32,
    t: u32,
    p: u32,
    l: u32,
}

#[derive(Serialize, Deserialize)]
struct Enc {
    alg: String,
    nonce: String,
    ciphertext: String,
}

fn argon2_kek(
    passphrase: &str,
    salt: &[u8],
    m: u32,
    t: u32,
    p: u32,
    l: u32,
) -> Result<[u8; KEY_LEN], VaultError> {
    if l as usize != KEY_LEN {
        return Err(VaultError::Other(format!(
            "vault: unsupported key length {l}"
        )));
    }
    let params = argon2::Params::new(m, t, p, Some(KEY_LEN))
        .map_err(|e| VaultError::Other(format!("vault: argon2 params: {e}")))?;
    let a2 = argon2::Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params);
    let mut kek = [0u8; KEY_LEN];
    a2.hash_password_into(passphrase.as_bytes(), salt, &mut kek)
        .map_err(|e| VaultError::Other(format!("vault: argon2: {e}")))?;
    Ok(kek)
}

pub(crate) fn wrap_key(passphrase: &str, key: &[u8; KEY_LEN]) -> Result<String, VaultError> {
    let mut salt = [0u8; SALT_LEN];
    getrandom::fill(&mut salt).map_err(|e| VaultError::Other(format!("vault: rand salt: {e}")))?;
    let mut kek = argon2_kek(
        passphrase,
        &salt,
        ARGON2_MEMORY,
        ARGON2_TIME,
        ARGON2_PAR,
        KEY_LEN as u32,
    )?;

    let cipher = Aes256Gcm::new_from_slice(&kek)
        .map_err(|_| VaultError::Other("vault: new cipher".into()))?;
    kek.zeroize();
    let mut nonce = [0u8; 12];
    getrandom::fill(&mut nonce)
        .map_err(|e| VaultError::Other(format!("vault: rand nonce: {e}")))?;
    let ciphertext = cipher
        .encrypt(
            &Nonce::try_from(nonce.as_slice()).expect("nonce is 12 bytes"),
            Payload {
                msg: key,
                aad: AAD_PREFIX,
            },
        )
        .map_err(|_| VaultError::Other("vault: seal export".into()))?;

    let out = ExportedKey {
        v: EXPORT_VERSION,
        kind: EXPORT_KIND.into(),
        kdf: Kdf {
            alg: KDF_ALGO.into(),
            salt: B64.encode(salt),
            m: ARGON2_MEMORY,
            t: ARGON2_TIME,
            p: ARGON2_PAR,
            l: KEY_LEN as u32,
        },
        enc: Enc {
            alg: ENC_ALGO.into(),
            nonce: B64.encode(nonce),
            ciphertext: B64.encode(ciphertext),
        },
    };
    serde_json::to_string_pretty(&out)
        .map_err(|e| VaultError::Other(format!("vault: marshal export: {e}")))
}

pub(crate) fn unwrap_key(passphrase: &str, data: &[u8]) -> Result<[u8; KEY_LEN], VaultError> {
    let ek: ExportedKey = serde_json::from_slice(data)
        .map_err(|e| VaultError::Other(format!("vault: parse export: {e}")))?;
    if ek.v != EXPORT_VERSION {
        return Err(VaultError::Other(format!(
            "vault: unsupported export version {}",
            ek.v
        )));
    }
    if ek.kind != EXPORT_KIND {
        return Err(VaultError::Other(format!(
            "vault: unexpected export kind {:?}",
            ek.kind
        )));
    }
    if ek.kdf.alg != KDF_ALGO {
        return Err(VaultError::Other(format!(
            "vault: unsupported kdf {:?}",
            ek.kdf.alg
        )));
    }
    if ek.enc.alg != ENC_ALGO {
        return Err(VaultError::Other(format!(
            "vault: unsupported cipher {:?}",
            ek.enc.alg
        )));
    }
    if ek.kdf.l as usize != KEY_LEN {
        return Err(VaultError::Other(format!(
            "vault: unsupported key length {}",
            ek.kdf.l
        )));
    }
    let salt = B64
        .decode(ek.kdf.salt.as_bytes())
        .map_err(|e| VaultError::Other(format!("vault: bad salt: {e}")))?;
    let nonce = B64
        .decode(ek.enc.nonce.as_bytes())
        .map_err(|e| VaultError::Other(format!("vault: bad nonce: {e}")))?;
    let ciphertext = B64
        .decode(ek.enc.ciphertext.as_bytes())
        .map_err(|e| VaultError::Other(format!("vault: bad ciphertext: {e}")))?;

    let mut kek = argon2_kek(passphrase, &salt, ek.kdf.m, ek.kdf.t, ek.kdf.p, ek.kdf.l)?;
    let cipher = Aes256Gcm::new_from_slice(&kek)
        .map_err(|_| VaultError::Other("vault: new cipher".into()))?;
    kek.zeroize();
    let plain = cipher
        .decrypt(
            &Nonce::try_from(nonce.as_slice()).expect("nonce is 12 bytes"),
            Payload {
                msg: &ciphertext,
                aad: AAD_PREFIX,
            },
        )
        .map_err(|_| VaultError::WrongPassphrase)?;
    if plain.len() != KEY_LEN {
        return Err(VaultError::Other(format!(
            "vault: decrypted key has wrong length {}",
            plain.len()
        )));
    }
    let mut key = [0u8; KEY_LEN];
    key.copy_from_slice(&plain);
    Ok(key)
}

/// Export the vault key wrapped under a passphrase (Argon2id + AES-256-GCM).
pub fn export_key(passphrase: &str) -> Result<String, VaultError> {
    if passphrase.len() < MIN_PASSPHRASE_LEN {
        return Err(VaultError::Other(format!(
            "vault: passphrase must be at least {MIN_PASSPHRASE_LEN} characters"
        )));
    }
    let key = key()?;
    wrap_key(passphrase, &key)
}

/// Import a wrapped key. No-op when the keychain already holds the same key;
/// ErrKeyConflict (KeyConflict) when it holds a different one.
pub fn import_key(passphrase: &str, data: &[u8]) -> Result<(), VaultError> {
    if passphrase.is_empty() {
        return Err(VaultError::EmptyPassphrase);
    }
    let key = unwrap_key(passphrase, data)?;
    match fetch_stored_key(&NOTES) {
        Ok(existing) if existing == key => Ok(()),
        Ok(_) => Err(VaultError::KeyConflict),
        Err(_) => store_key(&NOTES, &key),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wrap_unwrap_roundtrip() {
        let key = [9u8; KEY_LEN];
        let json = wrap_key("correct horse battery staple", &key).unwrap();
        assert!(json.contains("\"kind\": \"lpm-vault-key\""));
        assert!(json.contains("\"alg\": \"argon2id\""));
        assert!(json.contains("\"m\": 65536"));
        let back = unwrap_key("correct horse battery staple", json.as_bytes()).unwrap();
        assert_eq!(back, key);
        assert!(matches!(
            unwrap_key("wrong pass", json.as_bytes()).unwrap_err(),
            VaultError::WrongPassphrase
        ));
    }

    #[test]
    fn only_notes_with_something_in_them_hold_back_a_new_key() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("notes");
        assert!(!has_notes(&dir));
        std::fs::create_dir_all(dir.join("web")).unwrap();
        std::fs::write(dir.join(".DS_Store"), "x").unwrap();
        assert!(!has_notes(&dir));
        std::fs::write(dir.join("web/notes.db"), "").unwrap();
        assert!(!has_notes(&dir));
        std::fs::write(dir.join("web/notes.db"), "locked").unwrap();
        assert!(has_notes(&dir));
    }

    // Argon2id KEK must equal Go's golang.org/x/crypto/argon2.IDKey for the same
    // inputs — the highest interop risk (version/param/unit mismatch).
    // Golden: argon2.IDKey("password","0123456789abcdef",t=3,m=65536,p=4,len=32).
    #[test]
    fn argon2_matches_go_golden() {
        const GOLDEN: &str = "b8a64b68dea6b88ca8c8862be706aac37cbecda0db7bd68b48f8fa2e7feb6f3e";
        let kek = argon2_kek(
            "password",
            b"0123456789abcdef",
            ARGON2_MEMORY,
            ARGON2_TIME,
            ARGON2_PAR,
            32,
        )
        .unwrap();
        assert_eq!(hex::encode(kek), GOLDEN);
    }

    // A full export blob produced by Go's vault.wrapKey (passphrase "hunter2pass",
    // key = 32×0x42) must decrypt here — proves the whole wire format interops.
    #[test]
    fn decrypts_go_export() {
        const EXPORT_GOLDEN_B64: &str = "ewogICJ2IjogMSwKICAia2luZCI6ICJscG0tdmF1bHQta2V5IiwKICAia2RmIjogewogICAgImFsZyI6ICJhcmdvbjJpZCIsCiAgICAic2FsdCI6ICJsVTFmcUFWdjFRV0V0ZU93a1M2cEJ3PT0iLAogICAgIm0iOiA2NTUzNiwKICAgICJ0IjogMywKICAgICJwIjogNCwKICAgICJsIjogMzIKICB9LAogICJlbmMiOiB7CiAgICAiYWxnIjogImFlcy0yNTYtZ2NtIiwKICAgICJub25jZSI6ICJtRk1Hb3BxSmZ2czBZU2l2IiwKICAgICJjaXBoZXJ0ZXh0IjogImJzYVdNbGR2R25JL3ZheVhLRWNzTURuRUZTS29EZ2xKM28wUW92Rm84V3pmbEVGeUk5UFFLL1cxWW5vQ3FLNWwiCiAgfQp9";
        let json = B64.decode(EXPORT_GOLDEN_B64).unwrap();
        let key = unwrap_key("hunter2pass", &json).unwrap();
        assert_eq!(key, [0x42u8; KEY_LEN]);
        assert!(matches!(
            unwrap_key("bad", &json).unwrap_err(),
            VaultError::WrongPassphrase
        ));
    }
}
