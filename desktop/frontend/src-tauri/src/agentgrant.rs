//! Whether an agent may run commands on another computer without being asked
//! about it: its tab was allowed to (agentapprove.rs), or every agent of its
//! project was, until the user switches that computer off for the project in the
//! menu at its foot (workchoice.rs).
use crate::agentapprove::{Caller, Decision, Kind};
use crate::peerclient::Computer;
use crate::rt::AppHandle;
use crate::{workchoice, worksharing};

pub(crate) fn granted(app: &AppHandle, who: &Caller, computer: &Computer) -> bool {
    who.granted(Kind::Run, &computer.slug)
        || worksharing::tab_project(app, who)
            .is_some_and(|project| workchoice::of(&project).always.contains(&computer.slug))
}

/// The project a yes for all of it may be offered for: the tab is one of it, and
/// its menu has the switch that takes the yes back.
pub(crate) fn offered(app: &AppHandle, who: &Caller, computer: &Computer) -> Option<String> {
    worksharing::tab_project(app, who).filter(|project| {
        let choice = workchoice::of(project);
        choice.is_on(&computer.slug)
            && worksharing::state_of(computer, &choice) == worksharing::READY
    })
}

/// Remember `decision` for as long as the person said, and for the `project`
/// they were asked about: the tab may be in another one by now.
pub(crate) fn keep(
    app: &AppHandle,
    who: &Caller,
    decision: Decision,
    computer: &Computer,
    project: &str,
) {
    who.keep(decision, Kind::Run, &computer.slug);
    if decision != Decision::Project {
        return;
    }
    match workchoice::allow_always(project, &computer.slug) {
        Ok(()) => worksharing::changed(app, project),
        Err(e) => eprintln!("warning: work sharing: {e}"),
    }
}
