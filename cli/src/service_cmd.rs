//! `lpm service <service> <start|stop|restart> [-p <project>]` — drive one
//! service via the running app. The service name is matched exactly, as the app
//! does; one the project doesn't declare is refused with the list of those it does.

use crate::config::{self, Ctx};
use crate::control;
use crate::error::{resolve_run_target, RunError};
use crate::statussock::quote_arg;
use serde_json::json;

#[derive(clap::ValueEnum, Clone, Copy)]
pub enum Op {
    Start,
    Stop,
    Restart,
}

impl Op {
    fn verb(self) -> &'static str {
        match self {
            Op::Start => "start_service",
            Op::Stop => "stop_service",
            Op::Restart => "restart_service",
        }
    }
    fn past(self) -> &'static str {
        match self {
            Op::Start => "started",
            Op::Stop => "stopped",
            Op::Restart => "restarted",
        }
    }
    fn word(self) -> &'static str {
        match self {
            Op::Start => "start",
            Op::Stop => "stop",
            Op::Restart => "restart",
        }
    }
}

pub fn run(
    ctx: &Ctx,
    service: &str,
    op: Op,
    project: Option<&str>,
    as_json: bool,
) -> Result<(), RunError> {
    control::require_app(ctx)?;
    let file_name = resolve_run_target(ctx, project)?;
    let declared = config::resolve_project(ctx, &file_name).map_err(RunError::Internal)?;
    let names = declared.services.iter().map(|s| s.name.as_str());
    if let Some(unknown) = unknown_service(&file_name, service, names) {
        return Err(RunError::NotFound(unknown));
    }

    let line = format!(
        "{} {} {}",
        op.verb(),
        quote_arg(&file_name),
        quote_arg(service)
    );
    match control::send_command(ctx, &line) {
        Ok(_) => {
            if as_json {
                crate::util::print_json(&json!({
                    "ok": true,
                    "project": file_name,
                    "service": service,
                    "op": op.word(),
                }));
            } else {
                println!("{} {service} in {file_name}", op.past());
            }
            Ok(())
        }
        Err(e) => Err(e),
    }
}

fn unknown_service<'a>(
    project: &str,
    service: &str,
    declared: impl IntoIterator<Item = &'a str>,
) -> Option<String> {
    let names: Vec<&str> = declared.into_iter().collect();
    if names.contains(&service) {
        return None;
    }
    let hint = match names.is_empty() {
        true => "this project declares no services".to_string(),
        false => format!("declared services: {}", names.join(", ")),
    };
    Some(format!("service {service:?} not found in project {project:?}\n{hint}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_service_the_project_lacks_is_refused_with_the_declared_ones() {
        assert_eq!(unknown_service("shop", "web", ["api", "web"]), None);
        assert_eq!(
            unknown_service("shop", "nope", ["api", "web"]).unwrap(),
            "service \"nope\" not found in project \"shop\"\ndeclared services: api, web"
        );
        assert!(unknown_service("shop", "web", []).unwrap().ends_with("declares no services"));
    }
}
