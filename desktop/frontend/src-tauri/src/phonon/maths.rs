// How Phonon's arithmetic runs inside lpm. Left alone it takes every core,
// which is slower than a few, and its threads keep parts of each model they
// worked on, 256 MB in all, until lpm quits.
use std::num::NonZero;
use std::sync::Once;
use std::thread;
use xn::threadpool::{start_pool_with, PoolConfig};

// Beside the thread that asks.
const HELPERS: usize = 3;

/// Has to come before the first model is loaded: the threads stay as they start.
pub(super) fn settle() {
    static ONCE: Once = Once::new();
    ONCE.call_once(|| {
        xn_gemm_common::packed_cache::set_budget_mb(0);
        let others = thread::available_parallelism().map_or(1, NonZero::get) - 1;
        let pool = PoolConfig {
            workers: HELPERS.min(others),
            spin_budget: None,
        };
        start_pool_with(pool, |work| {
            thread::spawn(work);
        });
    });
}
