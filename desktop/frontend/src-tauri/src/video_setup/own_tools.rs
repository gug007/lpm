//! What a video needs on Linux and Windows: Node.js, and the tools explaincast
//! checks and installs for itself with its setup.js.
use super::{node, run, skill, VideoSetupPart, NEEDS_NODE};
use serde_json::Value;
use std::process::Command;

/// In the order they are set up, as setup.js names them.
const TOOLS: [&str; 4] = ["ffmpeg", "chromium", "reader", "voice"];

fn setup() -> Result<Command, String> {
    let script = skill::setup_script()?;
    if !node::is_ready() {
        return Err(NEEDS_NODE.into());
    }
    let mut cmd = crate::osproc::command("node");
    cmd.arg(script);
    crate::explaincast_dirs::apply(&mut cmd);
    Ok(cmd)
}

/// What setup.js says of its tools, or nothing when it can't be asked.
fn asked() -> Value {
    setup()
        .ok()
        .and_then(|mut cmd| cmd.arg("--check").output().ok())
        .and_then(|out| serde_json::from_slice(&out.stdout).ok())
        .unwrap_or_default()
}

fn parts(node: bool, tools: &Value) -> Vec<VideoSetupPart> {
    let is_ready = |id: &str| tools.get(id).and_then(Value::as_bool) == Some(true);
    std::iter::once(VideoSetupPart::new("node", node))
        .chain(TOOLS.map(|id| VideoSetupPart::new(id, is_ready(id))))
        .collect()
}

pub(super) fn check() -> Vec<VideoSetupPart> {
    parts(node::is_ready(), &asked())
}

pub(super) fn install(part: &str) -> Result<(), String> {
    match part {
        "node" => node::install(),
        tool if TOOLS.contains(&tool) => run(setup()?.arg(tool)),
        other => Err(format!("Unknown part: {other}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn ready(parts: &[VideoSetupPart]) -> Vec<(&str, bool)> {
        parts.iter().map(|part| (part.id, part.ready)).collect()
    }

    #[test]
    fn a_tool_is_ready_only_when_the_skill_says_so() {
        let said = json!({ "ffmpeg": true, "chromium": false, "voice": true });
        assert_eq!(
            ready(&parts(true, &said)),
            [
                ("node", true),
                ("ffmpeg", true),
                ("chromium", false),
                ("reader", false),
                ("voice", true)
            ]
        );
    }

    #[test]
    fn nothing_is_ready_while_the_skill_cant_be_asked() {
        assert!(parts(false, &Value::Null).iter().all(|part| !part.ready));
    }
}
