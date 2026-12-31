// Authenticator codes (RFC 6238) for a login saved with its authenticator key,
// so lpm can type the code a site asks for after the password.
use serde::{Deserialize, Serialize};
use sha1::Sha1;
use sha2::{Digest, Sha256, Sha512};
use zeroize::Zeroize;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Totp {
    /// The key in base32, upper case, without padding or spaces.
    pub secret: String,
    pub digits: u32,
    pub period: u64,
    /// "SHA1", "SHA256" or "SHA512".
    pub algorithm: String,
}

const NOT_A_KEY: &str = "That's not a setup key. It's the long code of letters and numbers the \
                         site shows beside its QR code, not the 6 digits that change.";
const BAD_LINK: &str = "Part of that otpauth:// link is missing or wrong. Copy it from the site \
                        again.";
const OTHER_CODES: &str = "That otpauth:// link is for a kind of code lpm can't make.";

impl Drop for Totp {
    fn drop(&mut self) {
        self.secret.zeroize();
    }
}

impl Totp {
    /// The key as a site shows it ("JBSW Y3DP …") or the otpauth:// address in
    /// its QR code.
    pub fn parse(text: &str) -> Result<Totp, String> {
        let text = text.trim();
        if let Some(rest) = text.strip_prefix("otpauth://") {
            return from_uri(rest);
        }
        let secret = normalize(text);
        // Digits alone can pass for base32, but they're the code, not its key.
        if secret.bytes().all(|b| b.is_ascii_digit()) || base32(&secret).is_none() {
            return Err(NOT_A_KEY.into());
        }
        Ok(Totp {
            secret,
            digits: 6,
            period: 30,
            algorithm: "SHA1".into(),
        })
    }

    pub fn now(&self) -> Result<String, String> {
        self.code_at(unix()?)
    }

    /// Seconds until the code changes.
    pub fn left(&self) -> u64 {
        self.left_at(unix().unwrap_or_default())
    }

    fn left_at(&self, unix: u64) -> u64 {
        let period = self.period.max(1);
        period - unix % period
    }

    pub fn code_at(&self, unix: u64) -> Result<String, String> {
        let mut key = base32(&self.secret).ok_or("the saved authenticator key is damaged")?;
        let counter = (unix / self.period.max(1)).to_be_bytes();
        let mac = match self.algorithm.as_str() {
            "SHA256" => hmac::<Sha256>(64, &key, &counter),
            "SHA512" => hmac::<Sha512>(128, &key, &counter),
            _ => hmac::<Sha1>(64, &key, &counter),
        };
        key.zeroize();
        let at = (mac[mac.len() - 1] & 0x0f) as usize;
        let bin = u32::from_be_bytes([mac[at] & 0x7f, mac[at + 1], mac[at + 2], mac[at + 3]]);
        let digits = self.digits.clamp(6, 8);
        Ok(format!(
            "{:0width$}",
            bin % 10u32.pow(digits),
            width = digits as usize
        ))
    }
}

fn unix() -> Result<u64, String> {
    Ok(std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_secs())
}

fn from_uri(rest: &str) -> Result<Totp, String> {
    let (kind, rest) = rest.split_once('/').ok_or(BAD_LINK)?;
    if !kind.eq_ignore_ascii_case("totp") {
        return Err(OTHER_CODES.into());
    }
    let query = rest.split_once('?').map(|(_, q)| q).unwrap_or_default();
    let mut totp = Totp {
        secret: String::new(),
        digits: 6,
        period: 30,
        algorithm: "SHA1".into(),
    };
    for pair in query.split('&') {
        let (k, v) = pair.split_once('=').unwrap_or((pair, ""));
        let v = urlencoding::decode(v).map_err(|_| BAD_LINK)?;
        match k.to_ascii_lowercase().as_str() {
            "secret" => totp.secret = normalize(&v),
            "digits" => totp.digits = v.parse().map_err(|_| BAD_LINK)?,
            "period" => totp.period = v.parse().map_err(|_| BAD_LINK)?,
            "algorithm" => totp.algorithm = v.to_ascii_uppercase(),
            _ => {}
        }
    }
    if !matches!(totp.algorithm.as_str(), "SHA1" | "SHA256" | "SHA512") {
        return Err(OTHER_CODES.into());
    }
    if !(6..=8).contains(&totp.digits) || totp.period == 0 {
        return Err(OTHER_CODES.into());
    }
    base32(&totp.secret).ok_or(BAD_LINK)?;
    Ok(totp)
}

fn normalize(text: &str) -> String {
    text.chars()
        .filter(|c| !c.is_whitespace() && *c != '-' && *c != '=')
        .map(|c| c.to_ascii_uppercase())
        .collect()
}

/// RFC 4648 base32, no padding. None for an empty or malformed key.
fn base32(text: &str) -> Option<Vec<u8>> {
    const ALPHABET: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    if text.is_empty() {
        return None;
    }
    let mut out = Vec::with_capacity(text.len() * 5 / 8);
    let (mut buffer, mut bits) = (0u64, 0u32);
    for c in text.bytes() {
        let value = ALPHABET.iter().position(|&a| a == c)? as u64;
        buffer = (buffer << 5) | value;
        bits += 5;
        if bits >= 8 {
            bits -= 8;
            out.push((buffer >> bits) as u8);
            buffer &= (1 << bits) - 1;
        }
    }
    (!out.is_empty()).then_some(out)
}

fn hmac<D: Digest>(block: usize, key: &[u8], message: &[u8]) -> Vec<u8> {
    let mut padded = if key.len() > block {
        D::digest(key).to_vec()
    } else {
        key.to_vec()
    };
    padded.resize(block, 0);
    let mut inner = D::new();
    inner.update(padded.iter().map(|b| b ^ 0x36).collect::<Vec<u8>>());
    inner.update(message);
    let inner = inner.finalize();
    let mut outer = D::new();
    outer.update(padded.iter().map(|b| b ^ 0x5c).collect::<Vec<u8>>());
    outer.update(inner);
    padded.zeroize();
    outer.finalize().to_vec()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rfc(algorithm: &str, seed: &[u8]) -> Totp {
        const ALPHABET: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
        let mut secret = String::new();
        let (mut buffer, mut bits) = (0u64, 0u32);
        for &b in seed {
            buffer = (buffer << 8) | b as u64;
            bits += 8;
            while bits >= 5 {
                bits -= 5;
                secret.push(ALPHABET[((buffer >> bits) & 31) as usize] as char);
            }
        }
        if bits > 0 {
            secret.push(ALPHABET[((buffer << (5 - bits)) & 31) as usize] as char);
        }
        Totp {
            secret,
            digits: 8,
            period: 30,
            algorithm: algorithm.into(),
        }
    }

    #[test]
    fn makes_the_codes_rfc_6238_lists() {
        let sha1 = rfc("SHA1", b"12345678901234567890");
        let sha256 = rfc("SHA256", b"12345678901234567890123456789012");
        let sha512 = rfc(
            "SHA512",
            b"1234567890123456789012345678901234567890123456789012345678901234",
        );
        for (time, a, b, c) in [
            (59, "94287082", "46119246", "90693936"),
            (1111111109, "07081804", "68084774", "25091201"),
            (20000000000, "65353130", "77737706", "47863826"),
        ] {
            assert_eq!(sha1.code_at(time).unwrap(), a);
            assert_eq!(sha256.code_at(time).unwrap(), b);
            assert_eq!(sha512.code_at(time).unwrap(), c);
        }
    }

    #[test]
    fn reads_a_key_as_sites_show_it_or_its_qr_address() {
        let shown = Totp::parse("jbsw y3dp ehpk 3pxp").unwrap();
        assert_eq!(shown.secret, "JBSWY3DPEHPK3PXP");
        assert_eq!((shown.digits, shown.period), (6, 30));
        let uri = Totp::parse(
            "otpauth://totp/Acme:dev%40acme.dev?secret=JBSWY3DPEHPK3PXP&issuer=Acme&digits=8&period=60&algorithm=sha256",
        )
        .unwrap();
        assert_eq!(
            (uri.digits, uri.period, uri.algorithm.as_str()),
            (8, 60, "SHA256")
        );
        assert_eq!(Totp::parse("not a key!").unwrap_err(), NOT_A_KEY);
        assert_eq!(Totp::parse("482 913").unwrap_err(), NOT_A_KEY);
        assert_eq!(
            Totp::parse("234 567").unwrap_err(),
            NOT_A_KEY,
            "all base32, still the code"
        );
        let link = |rest: &str| Totp::parse(&format!("otpauth://{rest}")).unwrap_err();
        assert_eq!(link("hotp/x?secret=JBSWY3DPEHPK3PXP"), OTHER_CODES);
        assert_eq!(link("totp/x?issuer=Acme"), BAD_LINK);
        assert_eq!(shown.code_at(0).unwrap().len(), 6);
    }

    #[test]
    fn counts_down_to_the_next_code() {
        let totp = Totp::parse("JBSWY3DPEHPK3PXP").unwrap();
        assert_eq!((totp.left_at(0), totp.left_at(9)), (30, 21));
        assert_eq!((totp.left_at(29), totp.left_at(30)), (1, 30));
        assert_ne!(totp.code_at(29), totp.code_at(30));
    }
}
