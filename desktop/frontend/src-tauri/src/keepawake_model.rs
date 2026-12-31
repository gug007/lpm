// What Keep awake holds to (keepawake_session.rs runs it): a mode, the choices
// for how it holds, and the agents it follows, with when it ends and what
// holding it means now.
use crate::keepawake::SessionHold;
use crate::keepawake_hold::{screen_supported, supported};
use crate::keepawake_sharing::Sharing;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

pub(crate) const MINUTE: i64 = 60_000;
pub(crate) const MAX_MINUTES: u64 = 99 * 60 + 59;
const MAX_TAIL_MINUTES: u32 = 120;

#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub(crate) enum Mode {
    #[default]
    Off,
    Agents,
    Until {
        at: i64,
    },
    Always,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct Prefs {
    pub(crate) tail_minutes: u32,
    pub(crate) screen: bool,
    pub(crate) battery: bool,
    pub(crate) floor: u8,
    /// An agent waiting for an answer holds it as one at work does.
    pub(crate) count_waiting: bool,
}

impl Default for Prefs {
    fn default() -> Self {
        Prefs {
            tail_minutes: 5,
            screen: true,
            battery: true,
            floor: 20,
            count_waiting: true,
        }
    }
}

#[derive(Deserialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PrefsPatch {
    pub(crate) tail_minutes: Option<u32>,
    pub(crate) screen: Option<bool>,
    pub(crate) battery: Option<bool>,
    pub(crate) floor: Option<u8>,
    pub(crate) count_waiting: Option<bool>,
    /// Not saved: put it to sleep once its agents finish, this one time.
    pub(crate) sleep_after: Option<bool>,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct Saved {
    pub(crate) mode: Mode,
    pub(crate) prefs: Prefs,
    /// A set time that took over from following agents goes back to it.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub(crate) agents_after: bool,
}

#[derive(Default, Debug)]
pub(crate) struct Session {
    pub(crate) saved: Saved,
    pub(crate) working: usize,
    pub(crate) waiting: usize,
    pub(crate) sharing: Sharing,
    // When the last agent finished, while waiting for agents: the countdown runs
    // from here.
    idle_since: Option<i64>,
}

impl Session {
    pub(crate) fn new(saved: Saved) -> Self {
        Session {
            saved,
            ..Session::default()
        }
    }

    fn tail_until(&self) -> Option<i64> {
        let tail = i64::from(self.saved.prefs.tail_minutes) * MINUTE;
        self.idle_since.map(|since| since + tail)
    }

    /// The agents that hold it: those at work, and those waiting for an answer
    /// unless they are left out.
    pub(crate) fn agents(&self) -> usize {
        let waiting = if self.saved.prefs.count_waiting {
            self.waiting
        } else {
            0
        };
        self.working + waiting
    }

    /// Starts the countdown when `change` leaves no agent that holds it, and
    /// ends it when one does again.
    fn follow_agents(&mut self, now: i64, change: impl FnOnce(&mut Self)) {
        let before = self.agents();
        change(self);
        if self.agents() > 0 {
            self.idle_since = None;
        } else if before > 0 && self.saved.mode == Mode::Agents {
            self.idle_since = Some(now);
        }
    }

    pub(crate) fn set_agents(&mut self, working: usize, waiting: usize, now: i64) {
        self.follow_agents(now, |s| {
            s.working = working;
            s.waiting = waiting;
        });
    }

    fn switch(&mut self, mode: Mode, agents_after: bool) {
        self.saved.mode = mode;
        self.saved.agents_after = agents_after;
        self.idle_since = None;
    }

    fn follows_agents(&self) -> bool {
        self.saved.mode == Mode::Agents || self.saved.agents_after
    }

    /// A set time picked on top of following agents goes back to it.
    pub(crate) fn set_mode(&mut self, mode: Mode) {
        let agents_after = matches!(mode, Mode::Until { .. }) && self.follows_agents();
        self.switch(mode, agents_after);
    }

    /// Awake at least until `at`, on top of the mode that is on: a later end
    /// stands, and following agents goes on once the time is up.
    pub(crate) fn hold_until(&mut self, at: i64) {
        match self.saved.mode {
            Mode::Always => {}
            Mode::Until { at: end } => self.saved.mode = Mode::Until { at: end.max(at) },
            _ => self.set_mode(Mode::Until { at }),
        }
    }

    pub(crate) fn set_prefs(&mut self, patch: &PrefsPatch, now: i64) {
        if let Some(count) = patch.count_waiting {
            self.follow_agents(now, |s| s.saved.prefs.count_waiting = count);
        }
        let prefs = &mut self.saved.prefs;
        if let Some(tail) = patch.tail_minutes {
            prefs.tail_minutes = tail.min(MAX_TAIL_MINUTES);
        }
        if let Some(screen) = patch.screen {
            prefs.screen = screen;
        }
        if let Some(battery) = patch.battery {
            prefs.battery = battery;
        }
        if let Some(floor) = patch.floor {
            prefs.floor = floor.min(95);
        }
    }

    /// Pushes back the end that is coming, a set time's or the countdown's
    /// after the last agent, by `minutes`.
    pub(crate) fn extend(&mut self, minutes: u64, now: i64) -> Result<(), String> {
        let by = minutes as i64 * MINUTE;
        match (self.saved.mode, self.ends_at()) {
            (Mode::Until { at }, _) => {
                let latest = now + MAX_MINUTES as i64 * MINUTE;
                self.saved.mode = Mode::Until {
                    at: (at.max(now) + by).min(latest),
                };
            }
            // The countdown runs from when the last agent finished, so moving
            // that later moves its end.
            (Mode::Agents, Some(until)) => {
                let tail = i64::from(self.saved.prefs.tail_minutes) * MINUTE;
                self.idle_since = Some(until.max(now) + by - tail);
            }
            _ => {
                return Err("Keep awake isn't counting down, so there's no time to add to.".into())
            }
        }
        Ok(())
    }

    /// Ends a set time that ran out and a countdown that finished.
    pub(crate) fn expire(&mut self, now: i64) {
        if matches!(self.saved.mode, Mode::Until { at } if at <= now) {
            let next = if self.saved.agents_after {
                Mode::Agents
            } else {
                Mode::Off
            };
            self.switch(next, false);
        }
        self.sharing.expire(now);
        if self.tail_until().is_some_and(|until| until <= now) {
            self.idle_since = None;
        }
    }

    pub(crate) fn active(&self, now: i64) -> bool {
        match self.saved.mode {
            Mode::Off => false,
            Mode::Agents => self.agents() > 0 || self.tail_until().is_some_and(|until| until > now),
            Mode::Until { at } => at > now,
            Mode::Always => true,
        }
    }

    /// When it lets go by itself: a set time's end, or the countdown's.
    pub(crate) fn ends_at(&self) -> Option<i64> {
        match self.saved.mode {
            Mode::Until { at } => Some(at),
            Mode::Agents if self.agents() == 0 => self.tail_until(),
            _ => None,
        }
    }

    /// When the machine may sleep: not at a set time's end that agents at work
    /// carry on from, nor while somebody is in a shared tab.
    pub(crate) fn lets_go_at(&self) -> Option<i64> {
        self.ends_at()
            .filter(|_| !(self.saved.agents_after && self.agents() > 0))
            .filter(|_| !self.sharing.somebody())
    }

    /// The countdown after the last agent runs.
    pub(crate) fn winding_down(&self, now: i64) -> bool {
        self.saved.mode == Mode::Agents && self.ends_at().is_some_and(|end| end > now)
    }

    pub(crate) fn hold(&self, now: i64) -> Option<SessionHold> {
        let prefs = self.saved.prefs;
        let active = self.active(now);
        (active || self.sharing.holds(now)).then_some(SessionHold {
            screen: active && prefs.screen,
            battery_floor: prefs.battery.then_some(prefs.floor),
        })
    }

    pub(crate) fn mode_name(&self) -> &'static str {
        match self.saved.mode {
            Mode::Off => "off",
            Mode::Agents => "agents",
            Mode::Until { .. } => "timed",
            Mode::Always => "always",
        }
    }

    pub(crate) fn wire(&self, now: i64) -> Value {
        let prefs = self.saved.prefs;
        json!({
            "supported": supported(),
            "screenSupported": screen_supported(),
            "mode": self.mode_name(),
            "active": self.active(now),
            "agents": self.agents(),
            "waiting": self.waiting,
            "agentsAfter": self.saved.agents_after,
            "sharing": self.sharing.holds(now),
            "endsIn": self.ends_at().map(|at| (at - now).max(0)),
            "tailMinutes": prefs.tail_minutes,
            "screen": prefs.screen,
            "battery": prefs.battery,
            "floor": prefs.floor,
            "countWaiting": prefs.count_waiting,
        })
    }
}

/// The mode a menu, phone or `lpm awake` names: "off", "agents", "always", or
/// "timed" for `minutes`.
pub(crate) fn parse_mode(name: &str, minutes: Option<u64>, now: i64) -> Result<Mode, String> {
    match name {
        "off" => Ok(Mode::Off),
        "agents" => Ok(Mode::Agents),
        "always" => Ok(Mode::Always),
        "timed" => Ok(Mode::Until {
            at: now + span_minutes(minutes)? as i64 * MINUTE,
        }),
        _ => Err(format!("Unknown Keep awake mode \"{name}\".")),
    }
}

/// The minutes from `now` until the clock next reads `at` ("18:00", "9:30"):
/// today while that's still ahead, else tomorrow.
pub(crate) fn minutes_until(at: &str, now: chrono::NaiveDateTime) -> Result<u64, String> {
    let bad = || format!("\"{at}\" isn't a time of day such as 18:00.");
    let (hours, minutes) = at.split_once(':').ok_or_else(bad)?;
    if hours.is_empty() || hours.len() > 2 || minutes.len() != 2 {
        return Err(bad());
    }
    let hours = hours.parse::<u32>().map_err(|_| bad())?;
    let minutes = minutes.parse::<u32>().map_err(|_| bad())?;
    let time = chrono::NaiveTime::from_hms_opt(hours, minutes, 0).ok_or_else(bad)?;
    let mut target = now.date().and_time(time);
    if target <= now {
        target += chrono::TimeDelta::days(1);
    }
    let seconds = (target - now).num_seconds();
    Ok(((seconds + 59) / 60).max(1) as u64)
}

pub(crate) fn span_minutes(minutes: Option<u64>) -> Result<u64, String> {
    minutes
        .filter(|m| (1..=MAX_MINUTES).contains(m))
        .ok_or_else(|| "Pick a time between 1 minute and 99 hours 59 minutes.".into())
}

#[cfg(test)]
#[path = "keepawake_model_tests.rs"]
mod tests;
