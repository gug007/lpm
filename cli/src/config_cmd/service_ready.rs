use super::{Mapping, Report, Value};
use crate::ready::ReadySpec;
use crate::restart::RestartSpec;

pub(super) fn validate_ready(map: &Mapping, path: &str, report: &mut Report) {
    let Some(value) = map.get(Value::String("ready".into())) else {
        return;
    };
    let field = format!("{path}.ready");
    let port = map
        .get(Value::String("port".into()))
        .and_then(Value::as_i64)
        .unwrap_or(0);
    let resolved = serde_norway::from_value::<ReadySpec>(value.clone())
        .map_err(|e| e.to_string())
        .and_then(|spec| spec.resolve(port));
    if let Err(error) = resolved {
        report.error(&field, error);
    }
}

pub(super) fn validate_restart(map: &Mapping, path: &str, report: &mut Report) {
    let Some(value) = map.get(Value::String("restart".into())) else {
        return;
    };
    let checked = serde_norway::from_value::<RestartSpec>(value.clone())
        .map_err(|e| e.to_string())
        .and_then(|spec| spec.on_crash());
    if let Err(error) = checked {
        report.error(&format!("{path}.restart"), error);
    }
}
