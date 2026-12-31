// Keep awake while somebody is in a tab this machine shares: from the first one
// joining until a minute after the last one left, so a reconnect doesn't let go.
use crate::keepawake_model::MINUTE;

#[derive(Default, Debug)]
pub(crate) struct Sharing {
    people: usize,
    left_at: Option<i64>,
}

impl Sharing {
    pub(crate) fn set_people(&mut self, people: usize, now: i64) {
        if people > 0 {
            self.left_at = None;
        } else if self.people > 0 {
            self.left_at = Some(now);
        }
        self.people = people;
    }

    pub(crate) fn somebody(&self) -> bool {
        self.people > 0
    }

    /// When it lets go, once everybody left.
    pub(crate) fn ends_at(&self) -> Option<i64> {
        self.left_at.map(|at| at + MINUTE)
    }

    pub(crate) fn holds(&self, now: i64) -> bool {
        self.somebody() || self.ends_at().is_some_and(|end| end > now)
    }

    pub(crate) fn expire(&mut self, now: i64) {
        if !self.holds(now) {
            self.left_at = None;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn holds_from_the_first_one_until_a_minute_after_the_last() {
        let mut sharing = Sharing::default();
        sharing.set_people(0, 0);
        assert!(!sharing.holds(0), "a link nobody uses");
        sharing.set_people(2, 0);
        sharing.set_people(1, MINUTE);
        assert!(sharing.holds(100 * MINUTE));
        assert_eq!(sharing.ends_at(), None);
        sharing.set_people(0, 100 * MINUTE);
        assert_eq!(sharing.ends_at(), Some(101 * MINUTE));
        assert!(sharing.holds(101 * MINUTE - 1));
        assert!(!sharing.holds(101 * MINUTE));
        sharing.expire(101 * MINUTE);
        assert_eq!(sharing.ends_at(), None);
    }

    #[test]
    fn coming_back_within_the_minute_goes_on() {
        let mut sharing = Sharing::default();
        sharing.set_people(1, 0);
        sharing.set_people(0, 0);
        sharing.set_people(0, MINUTE / 2);
        assert_eq!(sharing.ends_at(), Some(MINUTE));
        sharing.set_people(1, MINUTE / 2);
        assert_eq!(sharing.ends_at(), None);
    }
}
