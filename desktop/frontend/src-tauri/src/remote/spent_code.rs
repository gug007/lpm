//! The pairing code a phone just used, remembered for a minute. On a weak signal
//! the phone may never hear that it was paired: it gives up after ten seconds and
//! sends the same code again. That phone alone may, and its new credential takes
//! the place of the one it never got.
use super::{ct_eq, normalize_code};
use std::time::{Duration, Instant};

const RETRY_WINDOW: Duration = Duration::from_secs(60);

pub(super) struct SpentCode {
    code: String,
    phone_id: String,
    device_id: String,
    at: Instant,
}

impl SpentCode {
    pub(super) fn new(code: &str, phone_id: &str, device_id: &str) -> Self {
        Self {
            code: normalize_code(code),
            phone_id: phone_id.to_string(),
            device_id: device_id.to_string(),
            at: Instant::now(),
        }
    }

    /// The device `phone_id` was paired as with `code`, while it may still ask again.
    pub(super) fn paired_as(&self, code: &str, phone_id: &str) -> Option<&str> {
        let same_phone = !phone_id.is_empty() && self.phone_id == phone_id;
        let same_code = ct_eq(self.code.as_bytes(), normalize_code(code).as_bytes());
        (same_phone && same_code && self.at.elapsed() < RETRY_WINDOW)
            .then_some(self.device_id.as_str())
    }

    /// The same code, paired again: the minute still runs from the first time.
    pub(super) fn paired_again(&mut self, device_id: &str) {
        self.device_id = device_id.to_string();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_same_phone_may_repeat_the_code_and_only_for_a_minute() {
        let mut spent = SpentCode::new("AAAA-BBBB", "phone-1", "device-1");
        assert_eq!(spent.paired_as("aaaabbbb", "phone-1"), Some("device-1"));
        assert_eq!(spent.paired_as("AAAA-BBBC", "phone-1"), None);
        assert_eq!(spent.paired_as("AAAA-BBBB", "phone-2"), None);
        assert_eq!(
            SpentCode::new("AAAA-BBBB", "", "d").paired_as("AAAA-BBBB", ""),
            None
        );

        spent.paired_again("device-2");
        assert_eq!(spent.paired_as("AAAA-BBBB", "phone-1"), Some("device-2"));

        spent.at = Instant::now().checked_sub(RETRY_WINDOW).unwrap();
        assert_eq!(spent.paired_as("AAAA-BBBB", "phone-1"), None);
    }
}
