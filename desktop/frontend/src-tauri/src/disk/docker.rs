//! What Docker keeps from earlier builds, so the next one is faster. Docker's own
//! command deletes it and leaves images, containers and volumes, databases
//! included. Only a Docker that already runs on this computer is asked, never
//! one it's set to use on a server. On Windows its disk doesn't shrink again.
use super::tools::output_within;
use super::{Group, Item, Look, Place};
use crate::{osproc, sys};
use serde_json::Value;
use std::path::Path;
use std::time::Duration;

pub(super) const PLACE: &str = "docker";
const SOON: Duration = Duration::from_secs(20);

fn docker(args: &[&str], patience: Duration) -> Result<String, String> {
    let mut ask = osproc::command("docker");
    ask.args(args);
    output_within(ask, patience)
}

/// Where the Docker it's set to use listens.
fn endpoint() -> Option<String> {
    let set = std::env::var("DOCKER_HOST").ok().filter(|v| !v.is_empty());
    set.or_else(|| {
        let format = "{{.Endpoints.docker.Host}}";
        let said = docker(&["context", "inspect", "--format", format], SOON).ok()?;
        Some(said.trim().to_string())
    })
}

/// The socket of one on this computer; none for `ssh://` or `tcp://`.
fn socket(endpoint: &str) -> Option<&Path> {
    endpoint.strip_prefix("unix://").map(Path::new)
}

fn is_here() -> bool {
    !cfg!(windows)
        && sys::which("docker")
        && endpoint().is_some_and(|e| socket(&e).is_some_and(|socket| socket.exists()))
}

pub(super) fn places() -> Vec<Place> {
    let place = || Place::new(PLACE, "Docker");
    is_here().then(place).into_iter().collect()
}

fn reclaimable() -> Result<u64, String> {
    let said = docker(
        &["system", "df", "--format", "{{json .}}"],
        Duration::from_secs(120),
    )?;
    Ok(build_cache(&said))
}

/// The build cache's line of `docker system df`, and what of it nothing uses.
fn build_cache(said: &str) -> u64 {
    said.lines()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .find(|line| line["Type"] == "Build Cache")
        .and_then(|line| size(line["Reclaimable"].as_str()?))
        .unwrap_or(0)
}

/// "11.2GB" or "512MB (40%)", as Docker writes a size.
fn size(said: &str) -> Option<u64> {
    let said = said.split_whitespace().next()?;
    let digits = said.find(|c: char| c.is_ascii_alphabetic())?;
    let (number, unit) = said.split_at(digits);
    let times = match unit {
        "B" => 1.0,
        "kB" | "KB" => 1e3,
        "MB" => 1e6,
        "GB" => 1e9,
        "TB" => 1e12,
        _ => return None,
    };
    Some((number.parse::<f64>().ok()? * times) as u64)
}

pub(super) fn look() -> Result<Look, String> {
    // One that doesn't answer isn't running.
    let Some(bytes) = reclaimable().ok().filter(|_| is_here()) else {
        return Ok(Look::default());
    };
    let name = "Docker build cache";
    Ok(Look::of([Item::new(
        PLACE.into(),
        Group::Docker,
        name,
        bytes,
    )]))
}

pub(super) fn clean() -> Result<u64, String> {
    if !is_here() {
        return Err("Docker isn't running here any more.".into());
    }
    let said = docker(
        &["builder", "prune", "--all", "--force"],
        Duration::from_secs(15 * 60),
    )?;
    Ok(freed(&said))
}

/// From its last line: "Total reclaimed space: 11.2GB", or "Total: 11.2GB".
fn freed(said: &str) -> u64 {
    said.lines()
        .rev()
        .filter_map(|line| line.strip_prefix("Total")?.rsplit_once(':'))
        .find_map(|(_, size_said)| size(size_said))
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_the_build_cache_could_free() {
        let said = r#"{"Active":"2","Reclaimable":"3.1GB (80%)","Size":"3.9GB","TotalCount":"9","Type":"Images"}
{"Active":"0","Reclaimable":"0B","Size":"0B","TotalCount":"0","Type":"Local Volumes"}
{"Active":"0","Reclaimable":"11.2GB","Size":"12GB","TotalCount":"140","Type":"Build Cache"}"#;
        assert_eq!(build_cache(said), 11_200_000_000);
        assert_eq!(build_cache("Cannot connect to the Docker daemon"), 0);
    }

    #[test]
    fn reads_what_docker_freed() {
        assert_eq!(
            freed("ID\tRECLAIMABLE\nabc\ttrue\nTotal:\t512MB\n"),
            512_000_000
        );
        assert_eq!(freed("Total reclaimed space: 1.5GB\n"), 1_500_000_000);
        assert_eq!(freed("nothing"), 0);
    }

    #[test]
    fn a_docker_on_a_server_is_not_this_computers() {
        assert!(socket("ssh://me@server").is_none());
        assert!(socket("tcp://10.0.0.2:2376").is_none());
        assert_eq!(
            socket("unix:///var/run/docker.sock"),
            Some(Path::new("/var/run/docker.sock"))
        );
    }
}
