use crate::rt::AppHandle;
use crate::socketsrv::parse_options;
use std::collections::HashMap;

/// `check_start <project> [--profile=X | --services=a,b]`: what `lpm start` warns about, as JSON.
pub fn cmd_check_start(args: &[String], app: &AppHandle) -> String {
    let (positional, options) = parse_options(args);
    let Some(project) = positional.first() else {
        return "ERROR: usage: check_start <project> [--profile=X | --services=a,b]".into();
    };
    let profile = options.get("profile").cloned().unwrap_or_default();
    let found = match services_of(&options) {
        Some(services) => super::ports::check_services(app, project, services),
        None => super::ports::check(app, project, &profile),
    };
    serde_json::to_string(&found).unwrap_or_else(|_| "[]".into())
}

/// `port_conflicts <project> [--profile=X | --services=a,b]`: who is on the
/// ports that start needs, as JSON, for `lpm start` to ask about.
pub fn cmd_port_conflicts(args: &[String], app: &AppHandle) -> String {
    let (positional, options) = parse_options(args);
    let Some(project) = positional.first() else {
        return "ERROR: usage: port_conflicts <project> [--profile=X | --services=a,b]".into();
    };
    let found = match services_of(&options) {
        Some(services) => crate::portpolicy::services_conflicts(app, project, services),
        None => {
            let profile = options.get("profile").cloned().unwrap_or_default();
            crate::ports::check_port_conflicts(project.clone(), profile).unwrap_or_default()
        }
    };
    serde_json::to_string(&found).unwrap_or_else(|_| "[]".into())
}

/// The services a `--services=a,b` names, when it is there.
pub(crate) fn services_of(options: &HashMap<String, String>) -> Option<Vec<String>> {
    let names: Vec<String> = options
        .get("services")?
        .split(',')
        .map(str::trim)
        .filter(|name| !name.is_empty())
        .map(String::from)
        .collect();
    (!names.is_empty()).then_some(names)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_start_can_name_its_services() {
        let of = |line: &str| services_of(&parse_options(&[line.to_string()]).1);
        assert_eq!(of("--services=api,worker").unwrap(), ["api", "worker"]);
        assert_eq!(of("--services= api ,").unwrap(), ["api"]);
        assert_eq!(of("--services="), None);
        assert_eq!(of("--profile=api"), None);
    }
}
