// A slow answer that rarely changes (a process run, a folder walk), kept for a
// while per key.
use std::collections::HashMap;
use std::hash::Hash;
use std::sync::Mutex;
use std::time::{Duration, Instant};

pub(crate) struct TtlCache<K, V> {
    fresh: Duration,
    kept: Mutex<Option<HashMap<K, (V, Instant)>>>,
}

impl<K: Eq + Hash, V: Clone> TtlCache<K, V> {
    pub(crate) const fn new(fresh: Duration) -> Self {
        Self {
            fresh,
            kept: Mutex::new(None),
        }
    }

    /// The answer kept for `key` while it's fresh, else `make`'s, kept from
    /// now. `make` runs unlocked, so a slow one holds up no other key.
    pub(crate) fn get_or(&self, key: K, make: impl FnOnce() -> V) -> V {
        if let Some(value) = self.fresh(&key) {
            return value;
        }
        let value = make();
        self.keep(key, value.clone());
        value
    }

    /// `get_or` for an answer that can fail, keeping only a success.
    pub(crate) fn try_get_or<E>(
        &self,
        key: K,
        make: impl FnOnce() -> Result<V, E>,
    ) -> Result<V, E> {
        if let Some(value) = self.fresh(&key) {
            return Ok(value);
        }
        let value = make()?;
        self.keep(key, value.clone());
        Ok(value)
    }

    fn fresh(&self, key: &K) -> Option<V> {
        let kept = self.kept.lock().unwrap();
        let (value, at) = kept.as_ref()?.get(key)?;
        (at.elapsed() < self.fresh).then(|| value.clone())
    }

    /// Keep `value` for `key` from now, whatever was kept before.
    pub(crate) fn keep(&self, key: K, value: V) {
        self.kept
            .lock()
            .unwrap()
            .get_or_insert_with(HashMap::new)
            .insert(key, (value, Instant::now()));
    }

    /// Work `key` out afresh next time.
    pub(crate) fn forget(&self, key: &K) {
        if let Some(map) = self.kept.lock().unwrap().as_mut() {
            map.remove(key);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_an_answer_until_it_goes_stale_or_is_forgotten() {
        let cache: TtlCache<&str, u32> = TtlCache::new(Duration::from_secs(60));
        assert_eq!(cache.get_or("a", || 1), 1);
        assert_eq!(cache.get_or("a", || 2), 1);
        assert_eq!(cache.get_or("b", || 3), 3);
        cache.forget(&"a");
        assert_eq!(cache.get_or("a", || 4), 4);

        let stale: TtlCache<(), u32> = TtlCache::new(Duration::ZERO);
        assert_eq!(stale.get_or((), || 1), 1);
        assert_eq!(stale.get_or((), || 2), 2);
    }

    #[test]
    fn keeps_only_answers_that_worked() {
        let cache: TtlCache<&str, u32> = TtlCache::new(Duration::from_secs(60));
        assert_eq!(cache.try_get_or("a", || Err("down")), Err("down"));
        assert_eq!(cache.try_get_or("a", || Ok::<_, &str>(1)), Ok(1));
        assert_eq!(cache.try_get_or("a", || Err("down")), Ok(1));
        assert_eq!(cache.try_get_or("b", || Ok::<_, &str>(2)), Ok(2));
    }
}
