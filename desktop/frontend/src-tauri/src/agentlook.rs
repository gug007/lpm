//! One look for a computer that takes a command now (agentany.rs): the question
//! whether it may run on another one, and the command's place in every
//! computer's line at once (runqueue.rs, peer/agentturn.rs) until its turn comes
//! at one with room on its disk (runroom.rs). A computer switched on for the
//! project, or connected, while the command waits is asked too, and one switched
//! off or gone is asked no more.
use crate::agentany::Job;
use crate::agentapprove::{self, Decision};
use crate::agentexec::{self, LONGEST};
use crate::agentrace::{note_run, order, race, runs, Event, ANSWERS_IN, DENIED, HERE, STOPPED};
use crate::peerclient::{Computer, PeerClientHub};
use crate::runqueue::{Turn, HEAVY};
use crate::workwaits::Why;
use crate::{agentgrant, runroom, workchoice, workruns, worksharing};
use serde_json::json;
use std::collections::{BTreeSet, HashMap};
use std::io::Write;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex, OnceLock, Weak};
use std::time::Duration;

/// How long a question is left open before the next computer is tried as well,
/// so work doesn't stand still while nobody is there to answer.
const PATIENCE: Duration = Duration::from_secs(30);

/// A turn on another computer, given back when this goes unless the command
/// there has taken it.
pub(crate) struct Reserved {
    hub: PeerClientHub,
    slug: String,
    pub(crate) id: String,
}

impl Drop for Reserved {
    fn drop(&mut self) {
        give_back(&self.hub, &self.slug, &self.id);
    }
}

fn give_back(hub: &PeerClientHub, slug: &str, id: &str) {
    let done = json!({ "t": "agentTurnDone", "id": id }).to_string();
    let _ = hub.send_waiting(slug, done);
}

/// The computer that takes the command, with the turn it has there.
pub(crate) enum Taken {
    Here(Turn),
    There(Arc<Place>, Reserved),
}

enum Got {
    Here(Turn),
    There(Reserved),
}

type Answer = (usize, Event<Got>);

/// A computer the command may go to.
#[derive(Default)]
pub(crate) struct Place {
    /// None for this one.
    computer: Option<Computer>,
    /// It can't take the command any more: lost, or switched off.
    gone: AtomicBool,
    /// It holds off for lack of memory, or makes room on its disk, and isn't
    /// behind another run.
    short: AtomicBool,
    /// The question lpm shows about it, and the turn there it waits for.
    question: Mutex<Option<String>>,
    turn: Mutex<Option<String>>,
}

impl Place {
    fn of(computer: Option<Computer>) -> Arc<Place> {
        Arc::new(Place {
            computer,
            ..Default::default()
        })
    }

    fn id(&self) -> &str {
        self.computer.as_ref().map_or(HERE, |c| &c.slug)
    }

    /// The other computer it is; only [`Taken::There`] hands a place out.
    pub(crate) fn computer(&self) -> &Computer {
        self.computer.as_ref().expect("another computer")
    }

    fn gone(&self) -> bool {
        self.gone.load(Ordering::SeqCst)
    }

    fn is_another_that_can(&self) -> bool {
        self.computer.is_some() && !self.gone() && !self.short.load(Ordering::SeqCst)
    }
}

/// An `lpm exec` waiting for its turn on another computer.
struct Waiting {
    place: Arc<Place>,
    busy: Box<dyn Fn(Why) + Send>,
}

/// By turn id.
fn waiting() -> &'static Mutex<HashMap<String, Waiting>> {
    static WAITING: OnceLock<Mutex<HashMap<String, Waiting>>> = OnceLock::new();
    WAITING.get_or_init(Default::default)
}

/// An `agentExecState` frame for a turn rather than a command. `short`: that
/// computer holds off for lack of memory or room, not behind another run.
pub(crate) fn route_busy(id: &str, short: bool) {
    if let Some(waiting) = waiting().lock().unwrap().get(id) {
        waiting.place.short.store(short, Ordering::SeqCst);
        (waiting.busy)(if short { Why::Room } else { Why::Busy });
    }
}

/// `job` waits at `place`, the `i`th, for `why`.
fn busy(job: &Job, place: &Place, i: usize, tx: &Sender<Answer>, why: Why) {
    if !place.gone() {
        job.run.kept_by(place.id(), Some(why));
    }
    let _ = tx.send((i, Event::Busy));
}

/// The computers `computers` a project's command can be sent to without saying
/// which.
fn others(computers: Vec<Computer>, choice: &workchoice::Choice) -> Vec<Computer> {
    computers
        .into_iter()
        .filter(|c| worksharing::state_of(c, choice) == worksharing::READY)
        .filter(|c| choice.is_on(&c.slug))
        .collect()
}

/// The computers that can take `job` now, this one, as None, among them.
pub(crate) fn able(job: &Job) -> Vec<Option<Computer>> {
    if job.ask.on == HERE {
        return vec![None];
    }
    let choice = workchoice::of(&job.ask.project);
    let here = choice.here().then_some(None);
    let there = others(crate::peerclient::computers(&job.hub), &choice);
    here.into_iter()
        .chain(there.into_iter().map(Some))
        .collect()
}

/// What one command started while it looked for a computer, ended with the look.
struct Look {
    job: Arc<Job>,
    tx: Mutex<Sender<Answer>>,
    places: Mutex<Vec<Arc<Place>>>,
    /// The computers that could take it when they were last looked at.
    able: Mutex<BTreeSet<String>>,
    /// Why those that dropped out did.
    lost: Mutex<Vec<String>>,
    over: AtomicBool,
}

static LOOKS: Mutex<Vec<Weak<Look>>> = Mutex::new(Vec::new());

/// The computers, or which of them the user chose, may have changed: every
/// waiting command hears of it.
pub(crate) fn recheck() {
    let looks: Vec<_> = {
        let mut all = LOOKS.lock().unwrap();
        all.retain(|look| look.strong_count() > 0);
        all.iter().filter_map(Weak::upgrade).collect()
    };
    for look in looks {
        look.look_again();
    }
}

impl Look {
    fn over(&self) -> bool {
        self.over.load(Ordering::SeqCst)
    }

    fn places(&self) -> Vec<Arc<Place>> {
        self.places.lock().unwrap().clone()
    }

    fn look_again(&self) {
        let mut before = self.able.lock().unwrap();
        if self.over() {
            return;
        }
        let now = able(&self.job);
        let id = |c: &Option<Computer>| c.as_ref().map_or(HERE.to_string(), |c| c.slug.clone());
        let ids: BTreeSet<String> = now.iter().map(id).collect();
        let tx = self.tx.lock().unwrap().clone();
        for (i, place) in self.places().iter().enumerate() {
            if !place.gone() && !ids.contains(place.id()) {
                self.leave(place);
                let _ = tx.send((i, Event::Left));
            }
        }
        for computer in now.into_iter().filter(|c| !before.contains(&id(c))) {
            let mut places = self.places.lock().unwrap();
            places.push(Place::of(computer));
            let _ = tx.send((places.len() - 1, Event::Joined));
        }
        *before = ids;
    }

    /// Leave `place`'s line, or take back the question about it.
    fn leave(&self, place: &Place) {
        place.gone.store(true, Ordering::SeqCst);
        self.job.run.kept_by(place.id(), None);
        if place.computer.is_none() {
            HEAVY.recheck();
        }
        if let Some(id) = place.question.lock().unwrap().as_ref() {
            agentapprove::withdraw(&self.job.app, id);
        }
        if let Some(id) = place.turn.lock().unwrap().as_ref() {
            give_back(&self.job.hub, place.id(), id);
        }
    }

    fn try_at(&self, i: usize) {
        let place = self.places.lock().unwrap()[i].clone();
        let tx = self.tx.lock().unwrap().clone();
        let event = match &place.computer {
            None => {
                let busy = |why| busy(&self.job, &place, i, &tx, why);
                let behind = |ahead: Option<&str>| busy(ahead.map_or(Why::Room, |_| Why::Busy));
                let Some(turn) = self.wait_here(&place, behind) else {
                    return;
                };
                match self.room_here(&place, &mut || busy(Why::Room)) {
                    Ok(()) => Event::Won(Got::Here(turn)),
                    Err(why) => Event::Lost(why),
                }
            }
            Some(computer) => match self.allowed(&place, computer, i, &tx) {
                Ok(false) => Event::Denied,
                Ok(true) => match self.wait_there(&place, i, &tx) {
                    Ok(turn) => Event::Won(Got::There(turn)),
                    Err(e) => Event::Lost(e),
                },
                Err(e) => Event::Lost(e),
            },
        };
        if let Event::Lost(why) = &event {
            place.gone.store(true, Ordering::SeqCst);
            self.job.run.kept_by(place.id(), None);
            self.lost.lock().unwrap().push(why.clone());
        }
        let _ = tx.send((i, event));
    }

    fn wait_here(&self, place: &Place, behind: impl FnMut(Option<&str>)) -> Option<Turn> {
        // With no other computer left to take it, it runs here all the same.
        let another = || self.places().iter().any(|p| p.is_another_that_can());
        let wanted = || !self.over() && !place.gone();
        HEAVY.spare_turn(&self.job.ask.command, &another, &wanted, behind)
    }

    /// Whether there's room here for the code and what it builds, old runs making
    /// way for it if need be.
    fn room_here(&self, place: &Place, busy: &mut dyn FnMut()) -> Result<(), String> {
        let folder = self.job.code.folder_here()?;
        let wanted = || !self.over() && !place.gone();
        runroom::make(&folder, &wanted, busy).map_err(|short| short.on("this computer"))
    }

    /// Why no computer took it, `last` being the last one's reason: for want of
    /// room, what each of them has, unless someone stopped it.
    fn none_took(&self, last: String) -> String {
        if [DENIED, STOPPED, workruns::STOPPED].contains(&last.as_str()) {
            return last;
        }
        runroom::none_has(&self.lost.lock().unwrap()).unwrap_or(last)
    }

    /// A person's yes to running on `computer`, asked one at a time: "always" or
    /// "for this tab" then answers for the other commands waiting to ask, and any
    /// answer for the other parts of this one.
    fn allowed(
        &self,
        place: &Place,
        computer: &Computer,
        i: usize,
        tx: &Sender<Answer>,
    ) -> Result<bool, String> {
        let Job {
            app, who, batch, ..
        } = &*self.job;
        let known = || {
            agentgrant::granted(app, who, computer)
                .then_some(true)
                .or_else(|| batch.answer(&computer.slug))
        };
        if let Some(answer) = known() {
            return Ok(answer);
        }
        let _ = tx.send((i, Event::Asking));
        self.job.run.kept_by(&computer.slug, Some(Why::Answer));
        let answer = self.answer(place, computer, known);
        self.job.run.kept_by(&computer.slug, None);
        answer
    }

    fn answer(
        &self,
        place: &Place,
        computer: &Computer,
        known: impl Fn() -> Option<bool>,
    ) -> Result<bool, String> {
        static ONE: Mutex<()> = Mutex::new(());
        let Job {
            app, who, batch, ..
        } = &*self.job;
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(answer) = known() {
            return Ok(answer);
        }
        let Job {
            ask, code, setup, ..
        } = &*self.job;
        let what = Some((code, setup.as_ref()));
        let req = agentexec::request(app, who, ask, computer, &code.place(), what);
        let project = req.project.clone();
        *place.question.lock().unwrap() = Some(req.id.clone());
        let decision = agentapprove::ask_unless(app, req, &place.gone)?;
        agentgrant::keep(app, who, decision, computer, &project);
        let yes = decision != Decision::Deny;
        batch.answered(&computer.slug, yes);
        Ok(yes)
    }

    fn wait_there(
        &self,
        place: &Arc<Place>,
        i: usize,
        tx: &Sender<Answer>,
    ) -> Result<Reserved, String> {
        let turn = Reserved {
            hub: self.job.hub.clone(),
            slug: place.id().to_string(),
            id: uuid::Uuid::new_v4().to_string(),
        };
        {
            let mut known = place.turn.lock().unwrap();
            if self.over() || place.gone() {
                return Err(STOPPED.into());
            }
            *known = Some(turn.id.clone());
        }
        let (job, at, tx) = (self.job.clone(), place.clone(), tx.clone());
        let entry = Waiting {
            place: place.clone(),
            busy: Box::new(move |why| busy(&job, &at, i, &tx, why)),
        };
        waiting().lock().unwrap().insert(turn.id.clone(), entry);
        // An lpm there from before it looked for room makes nothing of the last two.
        let (repo, name) = self.job.code.identity();
        let frame = json!({ "t": "agentTurnWait", "id": turn.id, "command": self.job.ask.command,
            "repo": repo, "name": name });
        let granted = self.job.hub.peer_request(&turn.slug, LONGEST, frame);
        waiting().lock().unwrap().remove(&turn.id);
        granted.map(|_| turn)
    }

    /// Leave every line but the one `won`.
    fn end(&self, won: Option<usize>) {
        // Not while the computers are looked at again: that could leave this one.
        let _able = self.able.lock().unwrap();
        self.over.store(true, Ordering::SeqCst);
        HEAVY.recheck();
        for (i, place) in self.places().iter().enumerate() {
            if won == Some(i) {
                self.job.run.kept_by(place.id(), None);
            } else if !place.gone() {
                self.leave(place);
            }
        }
    }
}

/// Wait for the first computer free to take `job`.
pub(crate) fn pick(job: &Arc<Job>, w: &mut impl Write) -> Result<Taken, String> {
    let places: Vec<_> = able(job).into_iter().map(Place::of).collect();
    if places.is_empty() {
        return Err(crate::agentrace::NONE_ON.into());
    }
    let ids: Vec<&str> = places.iter().map(|p| p.id()).collect();
    let spared = ids.len() > 1 && ids.contains(&HERE) && workchoice::spares_here();
    let spots = order(&ids, &job.prefer, spared, &runs().lock().unwrap());
    let able = ids.into_iter().map(str::to_string).collect();
    let (tx, rx) = channel();
    let stop = tx.clone();
    job.run.on_stop(move || {
        let _ = stop.send((0, Event::Stopped));
    });
    let look = Arc::new(Look {
        job: job.clone(),
        tx: Mutex::new(tx),
        places: Mutex::new(places),
        able: Mutex::new(able),
        lost: Mutex::default(),
        over: AtomicBool::new(false),
    });
    {
        let mut looks = LOOKS.lock().unwrap();
        looks.retain(|look| look.strong_count() > 0);
        looks.push(Arc::downgrade(&look));
    }
    // What changed since it was looked up above has told nobody here.
    look.look_again();
    let start = |i| {
        let look = look.clone();
        std::thread::spawn(move || look.try_at(i));
    };
    let won = race(spots, &rx, (ANSWERS_IN, PATIENCE), start, |word| {
        if word != "tick" {
            job.run.waits();
        }
        writeln!(w, "PROGRESS {word}").and_then(|_| w.flush())
    });
    look.end(won.as_ref().ok().map(|(i, _)| *i));
    let (i, got) = won.map_err(|why| look.none_took(why))?;
    let place = look.places()[i].clone();
    note_run(&mut runs().lock().unwrap(), place.id());
    Ok(match got {
        Got::Here(turn) => Taken::Here(turn),
        Got::There(turn) => Taken::There(place, turn),
    })
}

#[cfg(test)]
#[path = "agentlook_tests.rs"]
mod tests;
