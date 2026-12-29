// Every automation paused at once, until a time or until someone resumes them,
// while each keeps its own switch. A run that comes due meanwhile is skipped,
// and once the pause is over its schedule counts on from there.
use super::*;

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq)]
pub(super) struct Pause {
    /// None until someone resumes them. A pause resumed by hand keeps the
    /// moment it was, for the scheduler to settle.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    until: Option<u64>,
}

impl Pause {
    pub(super) fn holds(&self, now: u64) -> bool {
        self.until.map_or(true, |until| until > now)
    }

    /// Up to when a run that came due is skipped. One set for the very time the
    /// pause ends at still runs.
    fn skips_to(&self, now: u64) -> u64 {
        self.until
            .map_or(now, |until| now.min(until.saturating_sub(1)))
    }

    /// Where a schedule that counted from `from` counts from now.
    pub(super) fn counts_from(&self, schedule: &Schedule, from: u64, now: u64, seed: u64) -> u64 {
        let to = self.skips_to(now);
        if is_due(schedule, from, to, seed) {
            to
        } else {
            from
        }
    }

    /// The first run `schedule` has once this is over, if it's known when.
    pub(super) fn first_after(&self, schedule: &Schedule, from: u64, seed: u64) -> Option<i64> {
        let until = self.until?;
        upcoming::next_run_at(schedule, from, until.saturating_sub(1), seed, false)
    }
}

/// The pause the scheduler has yet to settle, over or not.
pub(super) fn kept() -> Option<Pause> {
    let _g = state_lock().lock().unwrap();
    load_state_file().paused
}

/// Skips the run the job `key` names came due for during the pause. Returns
/// where its schedule counts from now.
pub(super) fn skip(
    pause: Pause,
    key: &str,
    schedule: &Schedule,
    from: u64,
    now: u64,
    seed: u64,
) -> u64 {
    let to = pause.counts_from(schedule, from, now, seed);
    if to != from {
        let _ = with_state(|f| f.jobs.entry(key.to_string()).or_default().schedule_from = Some(to));
    }
    to
}

/// Forgets a pause that's over, unless another began since it was read.
pub(super) fn settle(app: &AppHandle, pause: Pause) {
    let ended = with_state(|f| {
        let same = f.paused == Some(pause);
        if same {
            f.paused = None;
        }
        same
    });
    if ended == Ok(true) {
        refresh_rows(app, "");
    }
}

/// How long the scheduler may sleep: no longer than the pause lasts.
pub(super) fn sleep(most: Duration) -> Duration {
    let now = now_secs();
    match kept().and_then(|p| p.until) {
        Some(until) if until > now => most.min(Duration::from_secs(until - now)),
        _ => most,
    }
}

/// `paused` on each row: when it ends, or nothing if nobody knows.
pub(super) fn mark(rows: &mut [Value], pause: Option<Pause>) {
    let Some(pause) = pause.filter(|p| p.holds(now_secs())) else {
        return;
    };
    for row in rows.iter_mut().filter(|row| row["valid"] == json!(true)) {
        row["paused"] = json!(pause);
    }
}

#[tauri::command(async)]
pub fn pause_jobs(app: AppHandle, until: Option<u64>) -> Result<(), String> {
    if until.is_some_and(|until| until <= now_secs()) {
        return Err("That time has already passed.".to_string());
    }
    with_state(|f| f.paused = Some(Pause { until }))?;
    anchor::configs_changed();
    refresh_rows(&app, "");
    Ok(())
}

#[tauri::command(async)]
pub fn resume_jobs(app: AppHandle) -> Result<(), String> {
    let now = now_secs();
    with_state(|f| {
        if let Some(pause) = f.paused.as_mut().filter(|p| p.holds(now)) {
            pause.until = Some(now);
        }
    })?;
    anchor::configs_changed();
    refresh_rows(&app, "");
    Ok(())
}

#[cfg(test)]
#[path = "pause_tests.rs"]
mod tests;
