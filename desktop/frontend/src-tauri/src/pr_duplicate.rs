//! A full copy of a project on a pull request's branch, for work a worktree
//! that shares the project's Git history won't do for. The copy starts from the
//! last commit: uncommitted work stays in the project.
//!
//! A fork's code gets no trust and no install, as in `pr_worktree`.
use crate::pr_worktree::{read, remember, switch_to};
use crate::projects_crud::{self, CopyMarks, DuplicatePlan};
use crate::rt::AppHandle;

fn prepare(name: &str, number: u64) -> Result<DuplicatePlan, String> {
    projects_crud::prepare_named_copy(name, &format!("pr{number}"))
}

fn run(
    app: &AppHandle,
    plan: &DuplicatePlan,
    number: u64,
    reinstall_deps: bool,
) -> Result<(), String> {
    let pull = read(&plan.source_root().to_string_lossy(), number)?;
    let ours = pull.ours();
    let reinstall_deps = ours && reinstall_deps;
    let _awake = crate::appnap::hold();
    projects_crud::copy_folder(plan, true, reinstall_deps)?;

    let root = plan.new_root.to_string_lossy();
    if let Err(e) = switch_to(&root, number, !ours)
        .and_then(|branch| remember(&root, &branch, number, !ours, false))
    {
        let _ = crate::config::remove_folder(&plan.new_root);
        return Err(e);
    }
    let about = pull.about();
    let marks = CopyMarks {
        label: None,
        about: Some(&about),
    };
    projects_crud::settle_copy(app, plan, marks, ours, reinstall_deps)
}

/// Duplicates `name` onto pull request `number`, and answers with the copy's
/// name.
#[tauri::command(async)]
pub fn duplicate_onto_pull_request(
    app: AppHandle,
    name: String,
    number: u64,
    reinstall_deps: bool,
) -> Result<String, String> {
    let plan = prepare(&name, number)?;
    run(&app, &plan, number, reinstall_deps)?;
    Ok(plan.new_name)
}

/// `duplicate_onto_pull_request` for a paired computer, as
/// `start_duplicate_project` is for a copy.
#[tauri::command(async)]
pub fn start_duplicate_onto_pull_request(
    app: AppHandle,
    name: String,
    number: u64,
    reinstall_deps: bool,
) -> Result<String, String> {
    let plan = prepare(&name, number)?;
    Ok(projects_crud::duplicate_in_background(
        app,
        plan,
        move |app, plan| run(app, plan, number, reinstall_deps),
    ))
}
