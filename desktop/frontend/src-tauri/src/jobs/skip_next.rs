// One run left out while its automation stays on. The schedule counts on from
// it as if it had come, so the one after it is the next to start.
use super::*;

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq)]
pub(super) struct Skip {
    at: u64,
    /// Where the schedule counted from then. A run by hand moves an interval's
    /// gaps, and the run left out is no longer one of them.
    from: u64,
    /// Its time came, and it didn't run.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    done: bool,
}

impl JobState {
    /// The run left out, as long as `schedule` would start it otherwise.
    fn left_out(&self, schedule: &Schedule, now: u64) -> Option<u64> {
        let skip = self.skip.filter(|skip| !skip.done)?;
        let name = anchor::name_of(schedule);
        if self.needs_anchor(&name) {
            return None;
        }
        let from = self.counts_from(&name, now);
        let named = match schedule {
            Schedule::Interval { .. } => from == skip.from,
            _ => from < skip.at,
        };
        named.then_some(skip.at)
    }

    /// Where `schedule` counts from, with the run left out taken as done.
    pub(super) fn runs_from(&self, schedule: &Schedule, now: u64) -> u64 {
        self.left_out(schedule, now)
            .unwrap_or_else(|| self.counts_from(&anchor::name_of(schedule), now))
    }

    /// The run left out last, still to come or gone by, as the rows tell it.
    pub(super) fn skips(&self, schedule: &Schedule, now: u64) -> Option<u64> {
        self.skip
            .filter(|skip| skip.done)
            .map(|skip| skip.at)
            .or_else(|| self.left_out(schedule, now))
    }

    /// Notes that the time of the run left out came and went.
    fn pass_skipped(&mut self, schedule: &Schedule, now: u64) -> bool {
        let Some(at) = self.left_out(schedule, now).filter(|at| *at <= now) else {
            return false;
        };
        self.schedule_from = Some(at);
        if let Some(skip) = &mut self.skip {
            skip.done = true;
        }
        true
    }

    fn skip_next(
        &mut self,
        project: &str,
        job: &JobResolved,
        seen: Option<u64>,
        now: u64,
        pause: Option<pause::Pause>,
    ) -> Result<u64, String> {
        let name = anchor::name_of(&job.schedule);
        if self.needs_anchor(&name) {
            self.anchor(&name, now);
        }
        if !self.job_on(job) {
            return Err("This automation is off, so it has no run to skip.".into());
        }
        if let Some(at) = self.left_out(&job.schedule, now).filter(|at| *at > now) {
            return Ok(at);
        }
        // The pause leaves runs out itself, and may end before the one named here.
        if pause.is_some_and(|pause| pause.holds(now)) {
            return Err("Automations are paused, so no run is coming up to skip.".into());
        }
        let next = upcoming::next_run(job, project, self, now, true, pause)
            .map(|at| at as u64)
            .ok_or("This automation has no run coming up to skip.")?;
        if seen.is_some_and(|seen| seen <= now && seen != next) {
            return Err("That run has already started.".into());
        }
        if next <= now {
            return Err("That run is due now, so it's too late to skip it.".into());
        }
        let from = self.counts_from(&name, now);
        self.skip = Some(Skip {
            at: next,
            from,
            done: false,
        });
        Ok(next)
    }

    /// One whose time has gone by stays left out: taken back, it would be owed.
    fn unskip(&mut self, now: u64) {
        if self.skip.is_some_and(|skip| !skip.done && skip.at > now) {
            self.skip = None;
        }
    }
}

/// Settles a run left out whose time has come, for the job `st` is the state
/// of. Returns whether one was.
pub(super) fn settle(key: &str, st: &mut JobState, schedule: &Schedule, now: u64) -> bool {
    if !st.pass_skipped(schedule, now) {
        return false;
    }
    let _ = with_state(|f| {
        f.jobs
            .entry(key.to_string())
            .or_default()
            .pass_skipped(schedule, now)
    });
    true
}

/// `skips` on a row: when the run left out is or was due.
pub(super) fn set(row: &mut Value, at: Option<u64>) {
    if let Some(at) = at {
        row["skips"] = json!(at);
    }
}

/// Of the runs left out in a shared job's projects, the one its row tells: the
/// first to come, or else the last gone by.
pub(super) fn first(a: Option<u64>, b: Option<u64>, now: u64) -> Option<u64> {
    let (Some(x), Some(y)) = (a, b) else {
        return a.or(b);
    };
    Some(match (x > now, y > now) {
        (true, true) => x.min(y),
        (true, false) => x,
        (false, true) => y,
        (false, false) => x.max(y),
    })
}

/// What one computer tells another that may run the same job (machines.rs), so
/// the run isn't made there instead.
pub(crate) const HOST_CMD: &str = "host_skip_job_run";

fn tell_others(app: &AppHandle, key: &str, skip: bool) {
    let app = app.clone();
    let args = json!({ "key": key, "skip": skip });
    std::thread::spawn(move || {
        let Some(hub) = app.try_state::<crate::peerclient::PeerClientHub>() else {
            return;
        };
        for (_, slug, _, up) in hub.paired_hosts() {
            if up {
                let _ = hub.invoke_within(&slug, HOST_CMD, args.clone(), Duration::from_secs(5));
            }
        }
    });
}

/// The answer to another computer's HOST_CMD.
pub(crate) fn answer(app: &AppHandle, args: &Value) -> Result<Value, String> {
    let (project, id) = split_key(args.get("key").and_then(Value::as_str).unwrap_or_default());
    let job = resolve_one(project, id)?;
    if job.machines.is_none() {
        return Ok(Value::Null);
    }
    if args.get("skip").and_then(Value::as_bool).unwrap_or(false) {
        skip_here(app, project, &job, None)?;
    } else {
        unskip_here(app, project, &job)?;
    }
    Ok(Value::Null)
}

fn skip_here(
    app: &AppHandle,
    project: &str,
    job: &JobResolved,
    seen: Option<u64>,
) -> Result<u64, String> {
    let key = state_key(project, &job.id);
    let now = now_secs();
    let at = try_with_state(|f| {
        let pause = f.paused;
        f.jobs
            .entry(key.clone())
            .or_default()
            .skip_next(project, job, seen, now, pause)
    })?;
    refresh_rows(app, &key);
    Ok(at)
}

fn unskip_here(app: &AppHandle, project: &str, job: &JobResolved) -> Result<(), String> {
    let key = state_key(project, &job.id);
    with_state(|f| f.jobs.entry(key.clone()).or_default().unskip(now_secs()))?;
    refresh_rows(app, &key);
    Ok(())
}

/// Leaves out the job's next run in `project`, and says when that was. `seen`
/// is when the one asking saw it due: too late if it has started since.
#[tauri::command(async)]
pub fn skip_job_run(
    app: AppHandle,
    project: String,
    job_id: String,
    seen: Option<u64>,
) -> Result<u64, String> {
    let job = resolve_one(&project, &job_id)?;
    let at = skip_here(&app, &project, &job, seen)?;
    if job.machines.is_some() {
        tell_others(&app, &state_key(&project, &job_id), true);
    }
    Ok(at)
}

#[tauri::command(async)]
pub fn unskip_job_run(app: AppHandle, project: String, job_id: String) -> Result<(), String> {
    let job = resolve_one(&project, &job_id)?;
    unskip_here(&app, &project, &job)?;
    if job.machines.is_some() {
        tell_others(&app, &state_key(&project, &job_id), false);
    }
    Ok(())
}

#[cfg(test)]
#[path = "skip_next_tests.rs"]
mod tests;
