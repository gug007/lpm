// An `env` value that says where a secret is kept instead of holding it: a
// 1Password secret reference (`op://vault/item/field`), or the name it has in
// this computer's own keychain (`keychain://name`). What's behind one is read by
// envsecret.rs when something starts, and never written to a config.

const ONE_PASSWORD: &str = "op://";
const KEYCHAIN: &str = "keychain://";

#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub(crate) enum EnvRef {
    OnePassword(String),
    Keychain(String),
}

pub(crate) fn parse(value: &str) -> Option<EnvRef> {
    let value = value.trim();
    if value.starts_with(ONE_PASSWORD) {
        Some(EnvRef::OnePassword(value.to_string()))
    } else {
        value
            .strip_prefix(KEYCHAIN)
            .map(|name| EnvRef::Keychain(name.trim().to_string()))
    }
}

impl EnvRef {
    /// A reference that can't name anything as it's written.
    pub(crate) fn unfinished(&self) -> bool {
        match self {
            EnvRef::OnePassword(reference) => {
                let path = reference[ONE_PASSWORD.len()..].split('?').next();
                let parts: Vec<&str> = path.unwrap_or_default().split('/').collect();
                parts.len() < 3 || parts.iter().any(|part| part.trim().is_empty())
            }
            EnvRef::Keychain(name) => name.is_empty(),
        }
    }

    /// "Dev › Stripe › secret key"
    pub(crate) fn place(&self) -> String {
        let path = match self {
            EnvRef::OnePassword(reference) => reference[ONE_PASSWORD.len()..]
                .split('?')
                .next()
                .unwrap_or_default(),
            EnvRef::Keychain(name) => name,
        };
        path.split('/')
            .map(str::trim)
            .filter(|part| !part.is_empty())
            .collect::<Vec<_>>()
            .join(" › ")
    }
}

/// What the keychain entry `name` is stored as. One made of anything but letters,
/// digits, `-` and `_` is spelled out, since on Linux it names a file.
pub(crate) fn keychain_account(name: &str) -> String {
    let mut account = String::from("env-");
    for byte in name.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_') {
            account.push(byte as char);
        } else {
            account.push_str(&format!("%{byte:02X}"));
        }
    }
    account
}

#[cfg(test)]
#[path = "envref_tests.rs"]
mod tests;
