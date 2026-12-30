//! `lpm automations continue <id> [--at TIMESTAMP]`: a finished run's Claude
//! conversation carried on in a terminal tab, in the folder it worked in.

use crate::config::Ctx;
use crate::error::RunError;
use crate::job::{ensure_ok, request_value};
use crate::job_runtime::{conversation, projects, verb_line, Target};
use crate::util::print_json;
use clap::Args;
use serde_json::json;

#[derive(Args)]
pub struct ContinueArgs {
    #[command(flatten)]
    target: Target,
    #[arg(
        long,
        help = "The run's timestamp, as `history` prints it; defaults to the newest conversation"
    )]
    at: Option<u64>,
    #[arg(long)]
    json: bool,
}

pub fn continue_run(ctx: &Ctx, args: ContinueArgs) -> Result<(), RunError> {
    let id = &args.target.job_id;
    let projects = projects(ctx, &args.target)?;
    let (project, at) = conversation(ctx, id, &projects, args.at)?;
    ensure_ok(request_value(
        ctx,
        &verb_line("continue_job", &project, id, &at.to_string()),
    )?)?;
    if args.json {
        let project = (!project.is_empty()).then_some(&project);
        print_json(&json!({ "ok": true, "automation": id, "project": project, "at": at }));
    } else {
        println!("continuing the run at {at} of automation {id} in a terminal in the app");
    }
    Ok(())
}
