//! What a copy is waiting on while it's being made, for `lpm duplicate` and
//! `lpm worktree` in a terminal. Whoever asks hears it through `watch`; making a
//! copy any other way says the same to nobody.
use serde::Serialize;
use std::cell::RefCell;
use std::sync::mpsc::{self, Sender};

#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Step {
    Copy,
    Worktree,
    Pull,
    Install,
    Setup,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub(crate) struct Stage {
    name: String,
    done: Vec<Step>,
    now: Step,
    then: Vec<Step>,
}

struct Told {
    stage: Option<Stage>,
    /// The step under way didn't work out, though the copy goes on.
    missed: bool,
    mouth: Sender<Stage>,
}

thread_local! {
    static TOLD: RefCell<Option<Told>> = const { RefCell::new(None) };
}

/// Runs `work`, with `heard` called here for each step it says it's at.
pub(crate) fn watch<T: Send>(mut heard: impl FnMut(&Stage), work: impl FnOnce() -> T + Send) -> T {
    let (mouth, ear) = mpsc::channel();
    std::thread::scope(|scope| {
        let worker = scope.spawn(move || {
            TOLD.set(Some(Told {
                stage: None,
                missed: false,
                mouth,
            }));
            let made = work();
            TOLD.set(None);
            made
        });
        ear.iter().for_each(|stage| heard(&stage));
        worker
            .join()
            .unwrap_or_else(|panic| std::panic::resume_unwind(panic))
    })
}

fn tell(change: impl FnOnce(&mut Told) -> bool) {
    TOLD.with_borrow_mut(|told| {
        if let Some(told) = told {
            if change(told) {
                told.mouth.send(told.stage.clone().unwrap()).ok();
            }
        }
    });
}

/// The copy `name` starts on `first`, with `then` ahead of it.
pub(crate) fn begin(name: &str, first: Step, then: Vec<Step>) {
    tell(|told| {
        told.missed = false;
        told.stage = Some(Stage {
            name: name.to_string(),
            done: Vec::new(),
            now: first,
            then,
        });
        true
    });
}

/// It goes on to `step`. The ones before it that never came weren't needed.
pub(crate) fn at(step: Step) {
    tell(|told| {
        let missed = std::mem::take(&mut told.missed);
        let Some(stage) = told.stage.as_mut().filter(|stage| stage.now != step) else {
            return false;
        };
        let before = std::mem::replace(&mut stage.now, step);
        if !missed {
            stage.done.push(before);
        }
        if let Some(i) = stage.then.iter().position(|s| *s == step) {
            stage.then.drain(..=i);
        }
        true
    });
}

/// The step under way ended without doing what it's for.
pub(crate) fn missed() {
    tell(|told| {
        told.missed = true;
        false
    });
}

#[cfg(test)]
mod tests {
    use super::Step::*;
    use super::*;

    fn stage(done: &[Step], now: Step, then: &[Step]) -> Stage {
        Stage {
            name: "shop-a1".into(),
            done: done.into(),
            now,
            then: then.into(),
        }
    }

    fn heard(work: impl FnOnce() + Send) -> Vec<Stage> {
        let mut all = Vec::new();
        watch(|stage| all.push(stage.clone()), work);
        all
    }

    #[test]
    fn each_step_is_told_with_what_came_before_and_what_is_left() {
        let told = heard(|| {
            begin("shop-a1", Copy, vec![Pull, Install, Setup]);
            at(Pull);
            at(Install);
            at(Install);
            at(Setup);
        });
        assert_eq!(
            told,
            [
                stage(&[], Copy, &[Pull, Install, Setup]),
                stage(&[Copy], Pull, &[Install, Setup]),
                stage(&[Copy, Pull], Install, &[Setup]),
                stage(&[Copy, Pull, Install], Setup, &[]),
            ]
        );
        assert_eq!(
            serde_json::to_string(&told[1]).unwrap(),
            r#"{"name":"shop-a1","done":["copy"],"now":"pull","then":["install","setup"]}"#
        );
    }

    #[test]
    fn a_step_not_needed_and_one_that_failed_are_not_done() {
        let told = heard(|| {
            begin("shop-a1", Copy, vec![Pull, Install, Setup]);
            at(Pull);
            missed();
            at(Setup);
        });
        assert_eq!(told.last(), Some(&stage(&[Copy], Setup, &[])));
    }

    #[test]
    fn the_answer_comes_back_and_nobody_listening_is_fine() {
        assert_eq!(watch(|_| {}, || 7), 7);
        begin("shop-a1", Copy, vec![]);
        at(Setup);
        missed();
    }
}
