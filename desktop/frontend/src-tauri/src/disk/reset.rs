//! Emptying a simulator instead of deleting it. It keeps its name and its ID, so
//! projects and scripts that name it go on; its apps and sign-ins go. This is a
//! command of its own, not a way to clean: an older lpm on a connected computer
//! has to answer that it can't, and not delete the simulator.
use super::{in_background, simulators, Cleaned};

/// Empties the simulator `item` names, as the page listed it.
#[tauri::command]
pub async fn disk_reset(item: String) -> Result<Cleaned, String> {
    in_background(move || reset(&item)).await
}

fn reset(item: &str) -> Result<Cleaned, String> {
    match item.split_once('/') {
        Some((simulators::PREFIX, udid)) => Ok(Cleaned::all(simulators::reset(udid)?).noted(item)),
        _ => Err(format!("lpm can't reset {item:?}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_simulator_can_be_reset() {
        for item in [
            "build/web/target",
            "runtime/1",
            "emulator/Pixel",
            "simulators",
        ] {
            assert!(reset(item).unwrap_err().starts_with("lpm can't reset"));
        }
    }
}
